import { eq, like } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import * as schema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedOpportunitySite } from "@/test/opportunity-sites";

/**
 * Today's websites and Admin's "Run today's scans now" (15 Dec), against the
 * real schema. No scan is run for real: nothing is fetched, no screenshot,
 * no AI call.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown, ai: true, screenshots: true, send: vi.fn(), load: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/inngest/client", () => ({ inngest: { send: state.send, createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) } }));
vi.mock("@/lib/ai/client", () => ({ isAiConfigured: () => state.ai, anthropic: {}, MODELS: { GENERATION: "test" } }));
vi.mock("@/lib/site-intel/screenshot", () => ({ getScreenshotProvider: () => ({ available: () => state.screenshots, centsPerCapture: 1, capture: vi.fn() }) }));
vi.mock("@/lib/site-intel/storage", async (original) => ({ ...(await original<object>()), siteIntelStorageAvailable: () => true }));
vi.mock("./snapshot", () => ({ loadSite: state.load }));

import { opportunitiesDaily } from "@/inngest/functions/opportunities";
import { NotAdminError } from "@/lib/admin/guard";

import { getOpportunitiesAdmin, runTodaysScans, saveOpportunitySetting, scanWebsiteNow } from "./admin-actions";
import { candidatesQuery, recheckOne, scanWebsite, selectToday } from "./run";
import { adminList, listForWebsite, writeOpportunitySetting } from "./service";
import { AUTOMATIC_KEY, DAILY_LIMIT_KEY, ENABLED_KEY, MIN_AGE_KEY } from "./settings";
import { lastAutomaticScan } from "./today";

let test: TestDb;
const ADMIN = "admin@repget.test";
const DAY = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  state.session = { user: { id: "admin_user", email: ADMIN, emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
  state.ai = true;
  state.screenshots = true;
  state.send.mockReset().mockResolvedValue(undefined);
  state.load.mockReset();
  await test.db.delete(schema.websites);
  await test.db.delete(schema.jobOutbox);
  await test.db.delete(schema.adminAuditLog);
  await writeOpportunitySetting(ENABLED_KEY, 1, null);
  await writeOpportunitySetting(AUTOMATIC_KEY, 1, null);
  await writeOpportunitySetting(DAILY_LIMIT_KEY, null, null);
  await writeOpportunitySetting(MIN_AGE_KEY, null, null);
});

const runRow = (site: { websiteId: string; orgId: string }, values: Partial<typeof schema.websiteOpportunityRuns.$inferInsert>) =>
  test.db.insert(schema.websiteOpportunityRuns).values({ websiteId: site.websiteId, organizationId: site.orgId, status: "done", ...values });
const scansQueued = async () => (await test.db.select().from(schema.jobOutbox).where(like(schema.jobOutbox.eventId, "opportunity-scan:%"))).map((row) => row.data as { websiteId: string; trigger: string });

async function runDaily() {
  const sent: { id: string; name: string; data: unknown }[] = [];
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const step = {
    run: async (_id: string, fn: () => unknown) => JSON.parse(JSON.stringify((await fn()) ?? null)),
    sendEvent: async (_id: string, events: typeof sent) => void sent.push(...events),
  };
  const result = await (opportunitiesDaily as unknown as { handler: (input: unknown) => Promise<Record<string, unknown>> }).handler({ step, logger });
  return { result, sent, logger };
}

describe("the selection's SQL", () => {
  it("names the outer website in every subquery: never a bare id, which is the inner table's own", () => {
    const text = candidatesQuery(new Date(), 2, 20).toSQL().sql;
    expect(text.match(/website_id = "websites"\."id"/g)).toHaveLength(5);
    expect(text).toContain('|| "websites"."id"::text');
    expect(text).not.toMatch(/website_id = "id"/);
    expect(text).not.toMatch(/\|\| "id"/);
  });
});

describe("selectToday", () => {
  it("picks a Free website with a finished Website Health check, and one without", async () => {
    const crawled = await seedOpportunitySite(test.db, { plan: "free", crawl: "completed", ageDays: 12 });
    const uncrawled = await seedOpportunitySite(test.db, { plan: "free", ageDays: 11 });
    const paid = await seedOpportunitySite(test.db, { plan: "paid", crawl: "running", ageDays: 10 });
    await seedOpportunitySite(test.db, { plan: "none" });
    await seedOpportunitySite(test.db, { plan: "trial", ageDays: 1 });
    expect(await selectToday()).toMatchObject({ websiteIds: [crawled.websiteId, uncrawled.websiteId, paid.websiteId], reason: null, eligible: 3, usedToday: 0 });
  });

  it("keeps the pacing: Free once ever, the others every 14 days, and the day's limit", async () => {
    const free = await seedOpportunitySite(test.db, { plan: "free" });
    const trial = await seedOpportunitySite(test.db, { plan: "trial" });
    await runRow(free, { startedAt: new Date(Date.now() - 100 * DAY) });
    await runRow(trial, { startedAt: new Date(Date.now() - 13 * DAY) });
    expect(await selectToday()).toMatchObject({ websiteIds: [], reason: "nobody_eligible", eligible: 0 });

    const first = await seedOpportunitySite(test.db, { plan: "paid", ageDays: 20 });
    await seedOpportunitySite(test.db, { plan: "paid", ageDays: 5 });
    await writeOpportunitySetting(DAILY_LIMIT_KEY, 1, null);
    expect(await selectToday()).toMatchObject({ websiteIds: [first.websiteId], eligible: 2 });
    await runRow(first, { trigger: "admin" });
    expect(await selectToday()).toMatchObject({ websiteIds: [], reason: "limit_reached", eligible: 1, usedToday: 1 });
  });

  it("says why nobody is picked, with the number due all the same", async () => {
    await seedOpportunitySite(test.db);
    state.ai = false;
    expect(await selectToday()).toMatchObject({ websiteIds: [], reason: "missing_keys", missingKeys: ["ANTHROPIC_API_KEY"], eligible: 1 });
    await writeOpportunitySetting(ENABLED_KEY, 0, null);
    expect(await selectToday()).toMatchObject({ websiteIds: [], reason: "disabled", eligible: 1 });
  });

  it("picks no customer by itself until automatic scans are switched on, with the number due", async () => {
    await seedOpportunitySite(test.db);
    expect(await saveOpportunitySetting({ setting: "automatic", value: false })).toEqual({ ok: true });
    expect(await selectToday()).toMatchObject({ websiteIds: [], reason: "automatic_off", eligible: 1 });
    expect(await runTodaysScans()).toMatchObject({ ok: true, queued: 0 });
    expect(await scansQueued()).toEqual([]);
  });

  it("waits the administrators' number of days after a website was added, saved and audited", async () => {
    const site = await seedOpportunitySite(test.db, { ageDays: 5 });
    expect(await selectToday()).toMatchObject({ websiteIds: [site.websiteId], minAgeDays: 2 });
    expect(await saveOpportunitySetting({ setting: "min_age", value: 7 })).toEqual({ ok: true });
    expect(await selectToday()).toMatchObject({ websiteIds: [], reason: "nobody_eligible", minAgeDays: 7 });
    expect(await saveOpportunitySetting({ setting: "min_age", value: 61 })).toMatchObject({ ok: false });
    expect(await saveOpportunitySetting({ setting: "min_age", value: 0 })).toEqual({ ok: true });
    const fresh = await seedOpportunitySite(test.db, { ageDays: 0 });
    expect((await selectToday()).websiteIds).toContain(fresh.websiteId);
    const audit = await test.db.select().from(schema.adminAuditLog).where(eq(schema.adminAuditLog.action, "opportunity.settings_saved"));
    expect(audit.map((row) => row.summary).sort()).toEqual(["Days before a website's first scan: 2 -> 7", "Days before a website's first scan: 7 -> 0"]);
  });
});

describe("an address that is not a website (client, 19 Dec: a TikTok share link)", () => {
  const finding = (site: { websiteId: string; orgId: string }, signature: string) =>
    test.db.insert(schema.websiteOpportunities).values({
      websiteId: site.websiteId,
      organizationId: site.orgId,
      kind: "no_faq",
      signature,
      pageUrl: "https://example.test/",
      locale: "en",
      headline: "Answer questions",
      problem: "No answers.",
      solution: "We add answers.",
      status: "notified",
    });

  it("is never picked, and a real website beside it is", async () => {
    await seedOpportunitySite(test.db, { plan: "paid", domain: "vm.tiktok.com", ageDays: 20 });
    await seedOpportunitySite(test.db, { plan: "paid", domain: "linktr.ee", ageDays: 20 });
    const real = await seedOpportunitySite(test.db, { plan: "paid" });
    expect(await selectToday()).toMatchObject({ websiteIds: [real.websiteId], eligible: 1 });
  });

  it("is stopped before the page is even loaded, whoever asks, and the stop is recorded without a cost", async () => {
    const site = await seedOpportunitySite(test.db, { plan: "paid", domain: "vm.tiktok.com" });
    for (const trigger of ["cron", "admin", "test"] as const) expect(await scanWebsite(site.websiteId, { trigger })).toEqual({ outcome: "not_a_website", costCents: 0 });
    expect(state.load).not.toHaveBeenCalled();
    const runs = await test.db.select().from(schema.websiteOpportunityRuns).where(eq(schema.websiteOpportunityRuns.websiteId, site.websiteId));
    expect(runs.map((run) => [run.status, run.outcome, run.costCents])).toEqual(Array(3).fill(["skipped", "not_a_website", 0]));
    const asked = await scanWebsiteNow("vm.tiktok.com");
    expect(asked.ok).toBe(false);
    expect(!asked.ok && asked.error).toContain("not a website");
    expect(await scansQueued()).toEqual([]);
  });

  it("is not in the Admin list, only counted, and its owner is shown nothing", async () => {
    const link = await seedOpportunitySite(test.db, { plan: "paid", domain: "vm.tiktok.com" });
    const real = await seedOpportunitySite(test.db, { plan: "paid" });
    await finding(link, "a");
    await finding(link, "b");
    await finding(real, "c");
    const list = await adminList({});
    expect(list.rows.map((row) => row.domain)).toEqual([real.domain]);
    expect(list).toMatchObject({ total: 1, notWebsites: { findings: 2, domains: ["vm.tiktok.com"] } });
    expect(await listForWebsite(link.websiteId, link.orgId)).toEqual({ open: [], requested: [] });
    expect((await listForWebsite(real.websiteId, real.orgId)).open).toHaveLength(1);
  });
});

describe("the daily job", () => {
  it("queues today's websites once each, and returns what it did", async () => {
    const site = await seedOpportunitySite(test.db);
    const { result, sent } = await runDaily();
    expect(sent).toEqual([{ id: `opportunity-scan:${site.websiteId}:${today()}`, name: "opportunities/website.scan", data: { websiteId: site.websiteId, trigger: "cron" } }]);
    expect(result).toMatchObject({ queued: 1, reason: null, why: null, eligible: 1 });
  });

  it("logs and returns the reason when nobody is picked", async () => {
    await seedOpportunitySite(test.db);
    state.screenshots = false;
    const { result, sent, logger } = await runDaily();
    expect(sent).toEqual([]);
    expect(result).toMatchObject({ queued: 0, reason: "missing_keys", eligible: 1 });
    expect(result.why).toContain("SCREENSHOTONE_ACCESS_KEY");
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ reason: "missing_keys" }), expect.any(String));
  });
});

describe("Run today's scans now", () => {
  it("is for administrators only", async () => {
    await seedOpportunitySite(test.db);
    state.session = { user: { id: "u", email: "someone@example.test", emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
    await expect(runTodaysScans()).rejects.toBeInstanceOf(NotAdminError);
    expect(await scansQueued()).toEqual([]);
  });

  it("shows the number first, queues the daily job's own picks under its ids, is audited, and does nothing on a second press", async () => {
    const a = await seedOpportunitySite(test.db, { ageDays: 12 });
    const b = await seedOpportunitySite(test.db, { plan: "paid", ageDays: 11 });
    expect((await getOpportunitiesAdmin({})).today).toMatchObject({ toQueue: 2, alreadyQueued: 0, why: null });
    expect(await scansQueued()).toEqual([]);

    expect(await runTodaysScans()).toMatchObject({ ok: true, queued: 2 });
    expect(state.send.mock.calls.map(([event]) => event.id).sort()).toEqual([a, b].map((site) => `opportunity-scan:${site.websiteId}:${today()}`).sort());
    expect((await scansQueued()).every((data) => data.trigger === "admin")).toBe(true);
    const audit = await test.db.select().from(schema.adminAuditLog).where(eq(schema.adminAuditLog.action, "opportunity.scans_started"));
    expect(audit).toHaveLength(1);
    expect(audit[0].summary).toContain("2 websites");

    const second = await runTodaysScans();
    expect(second).toMatchObject({ ok: true, queued: 0 });
    expect(second.ok && second.message).toContain("already queued today");
    expect(state.send).toHaveBeenCalledTimes(2);
    expect((await getOpportunitiesAdmin({})).today).toMatchObject({ toQueue: 0, alreadyQueued: 2 });
  });

  it("says why nothing was queued", async () => {
    await writeOpportunitySetting(ENABLED_KEY, 0, null);
    expect(await runTodaysScans()).toMatchObject({ ok: true, queued: 0, message: "Nothing queued. Website opportunities is switched off." });
    await writeOpportunitySetting(ENABLED_KEY, 1, null);
    const none = await runTodaysScans();
    expect(none.ok && none.message).toContain("No website is due");
  });

  it("keeps the scans when the job queue is away, and says so", async () => {
    await seedOpportunitySite(test.db);
    state.send.mockRejectedValue(new Error("queue away"));
    const result = await runTodaysScans();
    expect(result).toMatchObject({ ok: true, queued: 1 });
    expect(result.ok && result.message).toContain("not sent to the job queue yet");
    expect(await scansQueued()).toHaveLength(1);
  });
});

describe("the last automatic scan", () => {
  it("is the daily job's last day with a run, administrators' runs left out", async () => {
    expect(await lastAutomaticScan()).toBeNull();
    const site = await seedOpportunitySite(test.db);
    await runRow(site, { trigger: "cron", outcome: "found", startedAt: new Date("2026-12-14T06:21:00Z") });
    await runRow(site, { trigger: "cron", outcome: "nothing", startedAt: new Date("2026-12-15T06:21:00Z") });
    await runRow(site, { trigger: "cron", outcome: "found", startedAt: new Date("2026-12-15T06:24:00Z") });
    await runRow(site, { trigger: "cron", outcome: "unreachable", status: "failed", startedAt: new Date("2026-12-15T06:25:00Z") });
    await runRow(site, { trigger: "admin", outcome: "found", startedAt: new Date("2026-12-15T12:00:00Z") });
    expect(await lastAutomaticScan()).toEqual({ at: new Date("2026-12-15T06:25:00Z"), websites: 3, found: 1, failed: 1 });
  });
});

describe("a website that cannot be read", () => {
  const read = (overrides: object = {}) => ({
    website: { id: "x", url: "https://example.test", brandName: null },
    articleTitles: [],
    snapshot: {
      homepageUrl: "https://example.test",
      homepageHtml: null,
      website: { industry: null, description: null, country: null, language: null, siteLanguages: [], services: [], blogUrl: null },
      pages: [],
      posts: [],
      sitemap: [],
      coverage: { read: 0, complete: false, knownUrls: [] },
      pageSpeed: null,
      mobileRender: null,
      now: new Date(),
      ...overrides,
    },
  });

  it("takes no screenshots, is recorded as failed and counts as looked at", async () => {
    const site = await seedOpportunitySite(test.db);
    state.load.mockResolvedValue(read());
    expect(await scanWebsite(site.websiteId, { trigger: "cron" })).toEqual({ outcome: "unreachable", costCents: 0 });
    expect(await test.db.select().from(schema.websiteOpportunityRuns)).toMatchObject([{ status: "failed", outcome: "unreachable", costCents: 0 }]);
    expect(await selectToday()).toMatchObject({ websiteIds: [], eligible: 0 });
  });

  it("does not call a problem fixed when too little of the website could be read", async () => {
    const site = await seedOpportunitySite(test.db);
    const [row] = await test.db
      .insert(schema.websiteOpportunities)
      .values({ websiteId: site.websiteId, organizationId: site.orgId, kind: "no_faq", pageUrl: "https://example.test", signature: "s1", status: "notified" })
      .returning({ id: schema.websiteOpportunities.id });
    const homepageHtml = `<html><body><h1>Example</h1><a href="/a">A</a><p>${"Words about the business. ".repeat(20)}</p></body></html>`;
    state.load.mockResolvedValue(read({ homepageHtml }));
    expect(await recheckOne(row.id)).toBe("unknown");
    state.load.mockResolvedValue(read({ homepageHtml, coverage: { read: 5, complete: false, knownUrls: [] } }));
    expect(await recheckOne(row.id)).toBe("still");
    state.load.mockResolvedValue(read({ homepageHtml, coverage: { read: 5, complete: false, knownUrls: ["https://example.test/faq"] } }));
    expect(await recheckOne(row.id)).toBe("fixed");
    expect((await adminList({})).rows).toMatchObject([{ id: row.id, plan: "free", status: "fixed" }]);
  });
});
