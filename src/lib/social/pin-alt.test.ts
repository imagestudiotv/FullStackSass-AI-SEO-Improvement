import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { creditSettings, platformControls, socialAccounts, socialSuggestions, socialTeams, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * A social Pin's alt text (Daniel's ticket of 2026-12-12) on a real
 * database, bundle.social answered from recorded shapes: the Pin's title as
 * before with the Admin switch pinterest_alt_text off; the one written by
 * the AI or edited in the review drawer with it on.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/websites/fetch-page", () => ({ fetchPage: async () => { throw new Error("ETIMEDOUT"); } }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
async function contextFor(websiteId: string) {
  const db = state.db as TestDb["db"];
  const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
  if (!site) throw new Error("not found");
  return { site, orgId: site.organizationId, userId: "user_1", access: "owner" };
}
vi.mock("@/lib/tenant", () => ({ requireWebsite: vi.fn(contextFor) }));
vi.mock("@/lib/websites/require-editor", () => ({ requireEditor: vi.fn(async (id: string) => ({ ok: true, context: await contextFor(id) })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));
vi.mock("@/lib/ai/client", () => ({ anthropic: { messages: { create: vi.fn() } }, isAiConfigured: () => true, MODELS: { GENERATION: "claude-sonnet-5" } }));

import { recordCredit } from "@/lib/backlinks/credits";

import { saveSocialAltText } from "./actions";
import { PINTEREST_ALT_CONTROL_KEY } from "./capabilities";
import { publishSuggestion } from "./publish";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(platformControls);
  await test.db.delete(creditSettings);
  await test.db.insert(creditSettings).values({ key: "price:social_post", value: 1 });
  vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "test-key");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const NOW = new Date("2026-12-12T07:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

async function scheduledPin(altText: string | null) {
  const { orgId, websiteId } = await seedWebsite(test);
  await test.db.insert(socialAccounts).values({
    websiteId,
    platform: "pinterest",
    username: "pin_user",
    bundleAccountId: "acc_pin",
    target: "Ideas",
    warmupEndsAt: new Date(NOW.getTime() - DAY),
  });
  await test.db.insert(socialTeams).values({ websiteId, teamId: `team_${websiteId.slice(0, 6)}` });
  await recordCredit(orgId, { type: "adjustment", amount: 5, note: "test" });
  const [row] = await test.db
    .insert(socialSuggestions)
    .values({
      websiteId,
      platform: "pinterest",
      kind: "post",
      day: "2026-12-12",
      status: "scheduled",
      scheduledFor: NOW,
      title: "Three lighting tips",
      body: "Soft light from a window does most of the work.",
      imageUrl: "https://files.example/pin.jpg",
      altText,
    })
    .returning();
  return { websiteId, row };
}

function bundle() {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes("/upload/from-url")) return new Response(JSON.stringify({ id: "up_pin" }), { status: 200 });
    if (init?.method === "POST") return new Response(JSON.stringify({ id: "post_pin", status: "SCHEDULED", error: null, errors: null, externalData: null }), { status: 200 });
    return new Response(JSON.stringify({ id: "post_pin", status: "SCHEDULED", error: null, errors: null, externalData: null }), { status: 200 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const pinData = (fetch: ReturnType<typeof bundle>) => {
  const call = fetch.mock.calls.find(([url, init]) => String(url).endsWith("/post/") && init?.method === "POST");
  return JSON.parse(String(call![1]!.body)).data.PINTEREST;
};

describe("a social Pin's alt text", () => {
  it("is the Pin's title with the switch off, as before", async () => {
    const { row } = await scheduledPin("A window-lit studio with a softbox");
    const fetch = bundle();
    expect(await publishSuggestion(row.id, NOW)).toBe("posting");
    expect(pinData(fetch)).toMatchObject({ boardName: "Ideas", altText: "Three lighting tips" });
  });

  it("is the one written for it with the switch on, else still the title", async () => {
    await test.db.insert(platformControls).values({ key: PINTEREST_ALT_CONTROL_KEY, enabled: true });
    const written = await scheduledPin("A window-lit studio with a softbox");
    let fetch = bundle();
    await publishSuggestion(written.row.id, NOW);
    expect(pinData(fetch).altText).toBe("A window-lit studio with a softbox");

    const none = await scheduledPin(null);
    fetch = bundle();
    await publishSuggestion(none.row.id, NOW);
    expect(pinData(fetch).altText).toBe("Three lighting tips");
  });

  it("is edited in the review drawer only with the switch on, and checked", async () => {
    const { websiteId, row } = await scheduledPin(null);
    expect(await saveSocialAltText(websiteId, row.id, "A softbox")).toEqual({ ok: false, error: "not_included" });
    await test.db.insert(platformControls).values({ key: PINTEREST_ALT_CONTROL_KEY, enabled: true });
    expect(await saveSocialAltText(websiteId, row.id, "x".repeat(501))).toEqual({ ok: false, error: "too_long" });
    expect(await saveSocialAltText(websiteId, row.id, "see https://example.com")).toEqual({ ok: false, error: "bad_link" });
    expect(await saveSocialAltText(websiteId, row.id, "  A  softbox by the window ")).toEqual({ ok: true, data: null });
    const [saved] = await test.db.select().from(socialSuggestions).where(eq(socialSuggestions.id, row.id));
    expect(saved.altText).toBe("A softbox by the window");
    expect(await saveSocialAltText(websiteId, "00000000-0000-0000-0000-000000000000", "A softbox")).toEqual({ ok: false, error: "not_found" });
  });
});
