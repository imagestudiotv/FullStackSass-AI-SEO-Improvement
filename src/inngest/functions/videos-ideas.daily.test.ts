import { randomUUID } from "node:crypto";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, organization, platformControls, videoIdeas, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** Admin -> Social posting -> "Daily video ideas": off by default, and then the morning job asks for nothing. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: (_options: unknown, handler: unknown) => handler } }));
vi.mock("@/lib/video/ideas", () => ({ moveMadeClipsOffPendingIdeas: vi.fn(async () => 0), suggestVideoIdeas: vi.fn(async () => ({ created: 20, reason: null })), writeExtraBatch: vi.fn() }));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin: vi.fn(async () => ({ email: "ops@repget.test" })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { getDailyVideoIdeasControl, setDailyVideoIdeas } from "@/lib/admin/daily-video-ideas";

import { suggestVideoIdeasJob, videoIdeasDaily } from "./videos-ideas";

let test: TestDb;
const websiteId = randomUUID();
const sendEvent = vi.fn();
const step = { run: async (_name: string, work: () => unknown) => work(), sendEvent };
const logger = { info: vi.fn() };
const run = (job: unknown, event?: unknown) => (job as (context: unknown) => Promise<unknown>)({ step, logger, event, attempt: 0 });

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  await test.db.insert(organization).values({ id: "org", name: "Brightframe Studio", slug: "org", createdAt: new Date() });
  await test.db.insert(websites).values({ id: websiteId, organizationId: "org", url: "https://brightframe.example", domain: "brightframe.example", status: "ready" });
  await test.db.insert(videoIdeas).values({ websiteId, day: "2026-12-01", title: "Made before", status: "posted", style: "pastel", language: "en", caption: "Made before", script: {} });
});
beforeEach(async () => {
  await test.db.delete(platformControls);
  await test.db.delete(adminAuditLog);
  sendEvent.mockClear();
});

describe("daily video ideas", () => {
  it("are off until an administrator turns them on: the job writes nothing", async () => {
    expect((await getDailyVideoIdeasControl()).enabled).toBe(false);
    expect(await run(videoIdeasDaily)).toEqual({ queued: 0, off: true });
    expect(sendEvent).not.toHaveBeenCalled();
  });

  it("come back when turned on, and stop again when turned off", async () => {
    expect(await setDailyVideoIdeas(true)).toEqual({ ok: true, data: { enabled: true } });
    expect(await run(videoIdeasDaily)).toEqual({ queued: 1 });
    expect(sendEvent).toHaveBeenCalledWith("queue-ideas", [{ name: "video/ideas.requested", data: { websiteId } }]);
    await setDailyVideoIdeas(false);
    sendEvent.mockClear();
    expect(await run(videoIdeasDaily)).toEqual({ queued: 0, off: true });
    expect(sendEvent).not.toHaveBeenCalled();
    expect((await test.db.select().from(adminAuditLog)).map((row) => row.action)).toEqual(["platform.control_changed", "platform.control_changed"]);
  });

  it("never stop the ideas a customer asks for", async () => {
    expect(await run(suggestVideoIdeasJob, { data: { websiteId } })).toMatchObject({ created: 20 });
  });
});
