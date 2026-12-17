import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { platformUsageEvents, serviceSpendLimits, serviceSpendNotices, usageEvents } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** The limits per service (Admin > Spending): when a paid call may start, and what the team hears. */

const state = vi.hoisted(() => ({ db: null as unknown, broken: false }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, {
    get: (_t, p) => {
      if (state.broken) throw new Error("the database is away");
      return Reflect.get(state.db as object, p);
    },
  }),
}));
vi.mock("@/lib/admin/guard", () => ({ adminEmails: () => ["ops@repget.test"] }));
const email = vi.hoisted(() => ({ send: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/email/send", () => ({ sendEmail: email.send }));

import { anthropicFetch } from "./anthropic-fetch";
import { forgetSpendingCache, noteRefusal, noteSpend, requireService, servicePause } from "./limits";
import { forgetNotices } from "./notices";
import { isServicePause, periodEnd, type ServiceId } from "./services";

let test: TestDb;
let org: { orgId: string; websiteId: string };
const NOW = new Date("2026-12-18T10:00:00Z");

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  org = await seedWebsite(test);
});
beforeEach(async () => {
  state.broken = false;
  for (const table of [usageEvents, platformUsageEvents, serviceSpendLimits, serviceSpendNotices]) await test.db.delete(table);
  forgetSpendingCache();
  forgetNotices();
  email.send.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

const limit = async (service: ServiceId, dailyUsd: string | null, monthlyUsd: string | null) => {
  await test.db.insert(serviceSpendLimits).values({ service, dailyUsd, monthlyUsd, updatedAt: NOW }).onConflictDoUpdate({ target: serviceSpendLimits.service, set: { dailyUsd, monthlyUsd } });
  forgetSpendingCache();
};
const spend = async (provider: string, costUsd: string, createdAt = NOW) => {
  await test.db.insert(usageEvents).values({ organizationId: org.orgId, kind: provider === "image" ? "image" : "llm", provider, costUsd, createdAt });
  forgetSpendingCache();
};
const subjects = () => email.send.mock.calls.map((call) => (call as unknown as [{ subject: string }])[0].subject);

describe("a limit per service", () => {
  it("without one, nothing is ever refused and nobody is told", async () => {
    await spend("anthropic", "5000");
    expect(await servicePause("anthropic", NOW)).toBeNull();
    expect(email.send).not.toHaveBeenCalled();
  });

  it("below it, calls go ahead; from 80% the team is told once, and calls still go ahead", async () => {
    await limit("anthropic", "10", null);
    await spend("anthropic", "7.90");
    expect(await servicePause("anthropic", NOW)).toBeNull();
    expect(email.send).not.toHaveBeenCalled();

    await spend("anthropic", "0.20");
    for (let call = 0; call < 3; call += 1) expect(await servicePause("anthropic", NOW)).toBeNull();
    expect(subjects()).toEqual(["Anthropic (Claude): 80% of the daily limit is used"]);
  });

  it("reached, it refuses until the next UTC day, tells the team once, and leaves the other services alone", async () => {
    await limit("anthropic", "10", "100");
    await spend("anthropic", "10");
    const pause = await servicePause("anthropic", NOW);
    expect(pause).toMatchObject({ service: "anthropic", reason: "limit", resetsAt: new Date("2026-12-19T00:00:00Z"), notBilled: true });
    expect(await servicePause("openai", NOW)).toBeNull();
    // Another server, or this one after a restart: the email is still sent once.
    forgetNotices();
    await servicePause("anthropic", NOW);
    expect(subjects()).toEqual(["Anthropic (Claude): the daily limit is reached"]);

    // The next day it works again by itself; the month's limit still counts both days.
    expect(await servicePause("anthropic", new Date("2026-12-19T00:00:01Z"))).toBeNull();
    await spend("anthropic", "90", new Date("2026-12-19T01:00:00Z"));
    expect(await servicePause("anthropic", new Date("2026-12-19T02:00:00Z"))).toMatchObject({ resetsAt: new Date("2027-01-01T00:00:00Z") });
    expect(await servicePause("anthropic", new Date("2027-01-01T00:00:01Z"))).toBeNull();
  });

  it("works again at once when the limit is raised", async () => {
    await limit("openai", "1", null);
    // Pictures recorded before the service had its own name are OpenAI's.
    await spend("image", "1.50");
    expect(await servicePause("openai", NOW)).not.toBeNull();
    await limit("openai", "5", null);
    expect(await servicePause("openai", NOW)).toBeNull();
  });

  it("counts what RepGet itself spent, and what was spent since the last read", async () => {
    await limit("google", "1", null);
    await test.db.insert(platformUsageEvents).values({ kind: "geo", provider: "google", purpose: "geo_check", costUsd: "0.60", createdAt: NOW });
    expect(await servicePause("google", NOW)).toBeNull();
    noteSpend("google", "geo", 0.5);
    expect(await servicePause("google", NOW)).not.toBeNull();
  });

  it("lets the call go ahead when the limit cannot be read, and logs it", async () => {
    await limit("anthropic", "1", null);
    await spend("anthropic", "50");
    state.broken = true;
    expect(await servicePause("anthropic", NOW)).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("knows the first of the next month", () => {
    expect(periodEnd("month", new Date("2026-12-31T23:59:59Z"))).toEqual(new Date("2027-01-01T00:00:00Z"));
  });
});

describe("the shared clients", () => {
  it("make no request while the service is paused, and the refusal is recognised", async () => {
    const network = vi.spyOn(globalThis, "fetch");
    await limit("anthropic", "0.01", null);
    await test.db.insert(usageEvents).values({ organizationId: org.orgId, kind: "llm", provider: "anthropic", costUsd: "1", createdAt: new Date() });
    const response = await anthropicFetch("https://api.anthropic.example/v1/messages", { method: "POST" });
    expect(network).not.toHaveBeenCalled();
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { message: string } };
    expect(isServicePause(new Error(body.error.message))).toBe(true);
    await expect(requireService("anthropic")).rejects.toSatisfy(isServicePause);
    network.mockRestore();
  });
});

describe("the limit in the provider's own account", () => {
  it.each<[string, number, string, boolean]>([
    ["Anthropic's monthly limit", 400, "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.", true],
    ["no prepaid credit", 400, "Your credit balance is too low to access the Anthropic API.", true],
    ["OpenAI out of quota", 429, "You exceeded your current quota, please check your plan and billing details.", true],
    ["an ordinary rate limit", 429, "This request would exceed your organization's rate limit of 50 requests per minute.", false],
    ["a bad request", 400, "messages: at least one message is required", false],
    ["an overloaded service", 529, "Overloaded", false],
  ])("%s", async (_name, status, text, recognised) => {
    expect((await noteRefusal("anthropic", status, text, NOW)) !== null).toBe(recognised);
    expect(email.send).toHaveBeenCalledTimes(recognised ? 1 : 0);
  });

  it("tells the team once a day, and keeps when it was last seen", async () => {
    const text = "Your credit balance is too low to access the Anthropic API.";
    await noteRefusal("anthropic", 400, text, NOW);
    const later = new Date("2026-12-18T15:00:00Z");
    await noteRefusal("anthropic", 400, text, later);
    expect(email.send).toHaveBeenCalledTimes(1);
    const [row] = await test.db.select().from(serviceSpendNotices);
    expect(row).toMatchObject({ kind: "provider_limit", period: "2026-12-18", detail: text, lastSeenAt: later });
    await noteRefusal("anthropic", 400, text, new Date("2026-12-19T09:00:00Z"));
    expect(email.send).toHaveBeenCalledTimes(2);
  });
});
