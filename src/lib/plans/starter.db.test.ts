import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { audits, geoPrompts, geoResults, jobOutbox, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { putOnPlan, seedWebsite } from "@/test/fixtures";

/**
 * Starter's monthly limits (client, 2026-12-19): one site audit and one AI
 * visibility check a calendar month, counted by the server and by the Monday
 * run alike, at no credits; every other plan as before. Real actions, job,
 * ledger and database; only sign-in, the queue and the assistants are stood in.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
async function context(websiteId: string) {
  const [site] = await (state.db as TestDb["db"]).select().from(websites).where(eq(websites.id, websiteId));
  return { site, orgId: site.organizationId, userId: "user_1", access: "owner" };
}
vi.mock("@/lib/tenant", () => ({ requireWebsite: vi.fn(context) }));
vi.mock("@/lib/websites/require-editor", () => ({ requireEditor: async (id: string) => ({ ok: true, context: await context(id) }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/client", () => ({
  inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));
const geo = vi.hoisted(() => ({ runCheck: vi.fn() }));
vi.mock("@/lib/geo/check", () => geo);
vi.mock("@/lib/ai/client", () => ({ anthropic: {}, isAiConfigured: () => true, MODELS: { GENERATION: "claude-opus-5-5", EXTRACTION: "claude-opus-5-5" } }));
vi.mock("@/lib/geo/competitors", () => ({ syncAiVisibilityCompetitors: async () => ({ added: [], usage: null }) }));

import { checkGeo } from "@/inngest/functions/check-geo";
import { startAudit } from "@/lib/audit/actions";
import { runGeoCheck } from "@/lib/geo/actions";
import { maxPromptsFor } from "@/lib/geo/allowance";
import { nextCheckAt } from "@/lib/geo/next-check";
import { STARTER_COPY } from "@/lib/i18n/starter-plan";
import { localiseStarterMessage } from "@/lib/plans/starter-messages";
import { LOCALES } from "@/lib/i18n/config";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-12T10:00:00Z"));
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("GOOGLE_AI_API_KEY", "");
  vi.stubEnv("GEO_RUNS_PER_QUESTION", "1");
  vi.stubEnv("GEO_ENGINES", "");
  geo.runCheck.mockReset();
  geo.runCheck.mockResolvedValue({ engine: "claude", mentioned: false, position: null, cited: false, competitors: [], excerpt: "", model: "m", webSearch: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

async function website(tier: string, questions = 12) {
  const { websiteId } = await seedWebsite(test, {});
  await putOnPlan(test, websiteId, tier);
  await test.db.insert(geoPrompts).values(Array.from({ length: questions }, (_, i) => ({ websiteId, prompt: `Who repairs roofs nearby ${i}?`, isSuggested: true })));
  return websiteId;
}
const step = { run: async (_id: string, fn: () => unknown) => fn(), sendEvent: vi.fn() };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const monday = (websiteId: string, at: string) => {
  vi.setSystemTime(new Date(at));
  return (checkGeo as unknown as { handler: (ctx: unknown) => Promise<{ checked: number }> }).handler({ event: { data: { websiteId, scheduled: true } }, step, logger });
};

describe("Starter's AI visibility check", () => {
  it("is one a month by hand, then opens on the first of the next", async () => {
    const websiteId = await website("starter");
    expect(await nextCheckAt(websiteId)).toBeNull();
    expect(await runGeoCheck(websiteId)).toEqual({ ok: true, data: null });
    expect(await nextCheckAt(websiteId)).toEqual(new Date("2027-02-01T00:00:00Z"));
    vi.setSystemTime(new Date("2027-01-28T10:00:00Z"));
    const refused = await runGeoCheck(websiteId);
    expect(refused).toEqual({ ok: false, error: "This month's AI visibility check is done. The next one opens on 2027-02-01." });
    vi.setSystemTime(new Date("2027-02-01T10:00:00Z"));
    expect((await runGeoCheck(websiteId)).ok).toBe(true);
  });

  it("is taken once by the Monday run, which asks no more than the plan's questions", async () => {
    const websiteId = await website("starter");
    expect(await maxPromptsFor(websiteId)).toBe(10);
    expect((await monday(websiteId, "2027-01-18T04:00:00Z")).checked).toBe(10);
    expect((await monday(websiteId, "2027-01-25T04:00:00Z")).checked).toBe(0);
    expect((await runGeoCheck(websiteId)).ok).toBe(false);
    expect(geo.runCheck).toHaveBeenCalledTimes(10);
    expect((await monday(websiteId, "2027-02-01T04:00:00Z")).checked).toBe(10);
    expect(await test.db.select().from(geoResults).where(eq(geoResults.websiteId, websiteId))).toHaveLength(20);
  });

  it("stays weekly, with 20 questions, on Grow", async () => {
    const websiteId = await website("grow");
    expect(await maxPromptsFor(websiteId)).toBe(20);
    expect((await monday(websiteId, "2027-01-18T04:00:00Z")).checked).toBe(12);
    expect((await monday(websiteId, "2027-01-25T04:00:00Z")).checked).toBe(12);
    expect(await nextCheckAt(websiteId)).toBeNull();
  });
});

describe("Starter's site audit", () => {
  it("is one a month, without credits, and opens again on the first", async () => {
    const websiteId = await website("starter");
    // Checked before: on another plan this one would cost credits, when priced.
    await test.db.insert(audits).values({ websiteId, score: 80 });
    await test.client.query("insert into credit_settings (key, value) values ('price:audit_rerun', 5) on conflict (key) do update set value = 5");
    expect(await startAudit(websiteId)).toEqual({ ok: true, data: null });
    vi.setSystemTime(new Date("2027-01-30T10:00:00Z"));
    expect(await startAudit(websiteId)).toEqual({ ok: false, error: "This month's site audit is done. The next one opens on 2027-02-01." });
    vi.setSystemTime(new Date("2027-02-01T00:00:01Z"));
    expect((await startAudit(websiteId)).ok).toBe(true);
    const jobs = await test.db.select({ data: jobOutbox.data }).from(jobOutbox).where(eq(jobOutbox.name, "website/audit.requested"));
    expect(jobs).toHaveLength(2);
  });

  it("is not limited to one a month on Grow", async () => {
    await test.client.query("delete from credit_settings");
    const websiteId = await website("grow");
    expect((await startAudit(websiteId)).ok).toBe(true);
    vi.setSystemTime(new Date("2027-01-12T12:00:00Z"));
    expect((await startAudit(websiteId)).ok).toBe(true);
  });
});

describe("Starter's refusals on screen", () => {
  it("are in the reader's language, with the day written out", () => {
    const wire = "This month's site audit is done. The next one opens on 2027-02-01.";
    expect(localiseStarterMessage(wire, "de")).toBe("Die Website-Prüfung dieses Monats ist erledigt. Die nächste ist ab 1. Februar möglich.");
    expect(localiseStarterMessage(wire, "en")).toBe("This month's site audit is done. The next one opens on 1 February.");
    expect(localiseStarterMessage("Anything else on 2027-02-01.", "de")).toBeNull();
    for (const locale of LOCALES) expect(Object.keys(STARTER_COPY[locale])).toEqual(Object.keys(STARTER_COPY.en));
  });
});
