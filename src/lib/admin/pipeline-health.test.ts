import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, articleVersions, pipelineEvents, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** Admin -> Content performance: what the pipeline's records say, counted, and nothing guessed. */

const state = vi.hoisted(() => ({ db: null as unknown, guard: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("./guard", () => ({ requireAdmin: state.guard, adminEmails: () => [] }));

import { AUTO_RELEASE_ACTOR } from "@/lib/articles/first-article-release";
import { reviewHash } from "@/lib/articles/review";

import { durations, getPipelineHealth } from "./pipeline-health";

const now = new Date("2026-12-20T12:00:00Z");
const ago = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
afterAll(async () => { await test.client.close(); });
beforeEach(async () => { await test.db.delete(pipelineEvents); await test.db.delete(websites); });
afterEach(() => vi.clearAllMocks());

const COMPONENTS = ["evidence", "competitors", "prices", "conditions", "offer", "links", "language", "format"];
const offer = { id: "O1", name: "Platter", quote: "Platter, 180", price: "180", url: "https://shop.example/platter", pageTitle: null, origin: "page", observedAt: "2026-12-16T10:00:00.000Z" };

function assessment(revision: string, open: Record<string, [status: string, code: string]> = {}, offers: unknown[] = []) {
  return {
    version: 1, policy: "test", revision, assessedAt: ago(5).toISOString(),
    checks: COMPONENTS.map((component) => ({
      component, status: open[component]?.[0] ?? "pass", code: open[component]?.[1] ?? "ok", field: "body", detail: "PRIVATE", excerpt: "PRIVATE",
    })),
    basis: {
      topic: { title: "t", targetKeyword: null, intent: null }, language: "en",
      seller: { ownNames: [], ownHosts: [], industry: null, services: [], country: null, language: null, area: null, places: [], servesWidely: false, competitors: [], allowedCompetitors: [] },
      excludedSellers: [], offers, ownStatements: [], voice: { person: "we", basis: "default" }, links: { allowedUrls: [], internalLinkTarget: 0, sources: false },
    },
  };
}

/** A written article; `writtenAt` null: no run was recorded with it. */
async function article(websiteId: string, title: string, values: Partial<typeof articles.$inferInsert> = {}, writtenAt: Date | null = ago(5)) {
  const text = { title, slug: null, metaDescription: null, bodyHtml: `<p>${title}</p>`, imageUrl: null, imageAlt: null };
  const [row] = await test.db.insert(articles).values({ websiteId, status: "draft", ...text, ...values }).returning({ id: articles.id });
  const hash = reviewHash(text);
  if (writtenAt) await test.db.insert(articleVersions).values({ articleId: row.id, bodyHtml: text.bodyHtml, createdAt: writtenAt, generationRun: `article-generate:${row.id}`, revisionHash: hash });
  return { id: row.id, hash };
}

describe("getPipelineHealth", () => {
  it("is for administrators only", async () => {
    state.guard.mockRejectedValueOnce(new Error("Not found"));
    await expect(getPipelineHealth(30, now)).rejects.toThrow("Not found");
  });

  it("answers null, not zero, where nothing was recorded", async () => {
    const health = await getPipelineHealth(30, now);
    expect(health.recordedSince).toBeNull();
    expect(health.waiting).toEqual({ count: 0, unrecorded: 0, oldest: null });
    expect(health.websites.firstDraft).toEqual({ medianHours: null, p95Hours: null, measured: 0, unrecorded: 0, waiting: 0 });
  });

  it("counts results and the checks behind them, when written and now, without their words", async () => {
    const { websiteId } = await seedWebsite(test);
    const hash = (title: string) => reviewHash({ title, slug: null, metaDescription: null, bodyHtml: `<p>${title}</p>`, imageUrl: null, imageAlt: null });
    await article(websiteId, "Clear", { assessment: assessment(hash("Clear"), {}, [offer]) });
    const held = await article(websiteId, "Held", { assessment: assessment(hash("Held"), { offer: ["warning", "own_offer_missing"] }), reviewStatus: "pending" }, ago(30));
    await article(websiteId, "Blocked", { assessment: assessment(hash("Blocked"), { prices: ["block", "price_unsupported"], offer: ["warning", "own_offer_missing"] }), reviewStatus: "pending" }, ago(10));
    await article(websiteId, "Edited", { assessment: assessment("another text") });
    await article(websiteId, "Broken", { assessment: { version: 9, assessedAt: ago(5).toISOString() } });
    await article(websiteId, "Old", { assessment: { ...assessment(hash("Old")), assessedAt: ago(24 * 40).toISOString() }, reviewStatus: "pending" }, null);
    const event = (code: string, detail: Record<string, string> | null, at = ago(5)) => ({ websiteId, articleId: held.id, stage: "checks", code, level: "info", detail, createdAt: at });
    await test.db.insert(pipelineEvents).values([
      event("article_clear", {}), event("article_held", { own_offer_missing: "warning" }),
      event("article_held", { price_unsupported: "block", own_offer_missing: "warning" }), event("article_held", { price_unsupported: "block" }, ago(24 * 40)),
    ]);

    const health = await getPipelineHealth(30, now);
    expect(health.whenWritten).toEqual({ clear: 1, held: 1, blocked: 1 });
    expect(health.now).toEqual({ clear: 1, held: 2, blocked: 1, unreadable: 1, capped: false });
    expect(health.checks).toEqual([
      { code: "own_offer_missing", whenWritten: 2, now: 2, worst: "warning" },
      { code: "price_unsupported", whenWritten: 1, now: 1, worst: "block" },
      { code: "text_changed_since_check", whenWritten: 0, now: 1, worst: "unavailable" },
    ]);
    expect(health.offers).toMatchObject({ found: 1, none: 3 });
    expect(health.waiting).toEqual({ count: 3, unrecorded: 1, oldest: { id: held.id, writtenAt: ago(30) } });
    expect(health.fallbacks).toEqual([]);
    expect(JSON.stringify(health)).not.toMatch(/PRIVATE|shop\.example/);
  });

  it("groups research outcomes and the steps that went on without a result", async () => {
    const { websiteId } = await seedWebsite(test);
    const one = await article(websiteId, "One", { research: { status: "ready", diagnostics: { outcome: "enough_sources" } } });
    const two = await article(websiteId, "Two", { research: { status: "incomplete", diagnostics: { outcome: "only_sellers" } } });
    await article(websiteId, "Three", { research: { status: "incomplete", diagnostics: { outcome: "only_sellers" } } });
    await article(websiteId, "Four");
    await article(websiteId, "Earlier", { research: { status: "ready" } }, ago(24 * 40));
    const event = (articleId: string, stage: string, code: string, level: string) => ({ websiteId, articleId, stage, code, level, createdAt: ago(3) });
    await test.db.insert(pipelineEvents).values([
      event(one.id, "media", "cover_failed", "warning"), event(one.id, "media", "cover_failed", "warning"), event(two.id, "media", "cover_failed", "warning"),
      event(two.id, "writing", "own_offers_no_prices", "info"),
    ]);
    const health = await getPipelineHealth(7, now);
    expect(health.research).toEqual([
      { status: "incomplete", outcome: "only_sellers", articles: 2 },
      { status: "none", outcome: null, articles: 1 },
      { status: "ready", outcome: "enough_sources", articles: 1 },
    ]);
    expect(health.fallbacks).toEqual([{ stage: "media", code: "cover_failed", level: "warning", times: 3, articles: 2, websites: 1, lastAt: ago(3) }]);
    expect(health.offers.reasons).toEqual([{ code: "own_offers_no_prices", articles: 1 }]);
    expect(health.recordedSince).toEqual(ago(3));
  });

  it("compares what a person approved with the first text written, and never counts RepGet's own approval", async () => {
    const { websiteId } = await seedWebsite(test);
    const approve = async (title: string, edited: boolean, by: string, writtenAt: Date | null = ago(5)) => {
      const hash = edited ? "edited" : reviewHash({ title, slug: null, metaDescription: null, bodyHtml: `<p>${title}</p>`, imageUrl: null, imageAlt: null });
      await article(websiteId, title, { reviewStatus: "approved", reviewApprovedAt: ago(2), reviewApprovedBy: by, reviewApprovedHash: hash }, writtenAt);
    };
    await approve("As written", false, "team@repget.test");
    await approve("Edited", true, "team@repget.test");
    await approve("No record", false, "team@repget.test", null);
    await approve("Automatic", false, AUTO_RELEASE_ACTOR);
    expect((await getPipelineHealth(30, now)).acceptance).toEqual({ unchanged: 1, changed: 1, unrecorded: 1 });
  });

  it("measures a new website's wait only from recorded times", async () => {
    const sites = await Promise.all([0, 1, 2, 3].map(() => seedWebsite(test)));
    await test.db.update(websites).set({ createdAt: ago(48) });
    await article(sites[0].websiteId, "Fast", { firstLiveAt: ago(40) }, ago(46));
    await article(sites[1].websiteId, "Slow", {}, ago(42));
    await article(sites[2].websiteId, "Not recorded", { status: "published" }, null);
    const { added, firstDraft, live } = (await getPipelineHealth(7, now)).websites;
    expect(added).toBe(4);
    expect(firstDraft).toEqual({ medianHours: 4, p95Hours: null, measured: 2, unrecorded: 1, waiting: 1 });
    expect(live).toEqual({ medianHours: 8, p95Hours: null, measured: 1, unrecorded: 1, waiting: 2 });
  });

  it("gives a 95th percentile only from enough measurements", () => {
    const hours = Array.from({ length: 20 }, (_, i) => (i + 1) * 3_600_000);
    expect(durations(hours, { unrecorded: 0, waiting: 0 })).toMatchObject({ medianHours: 10.5, p95Hours: 19 });
    expect(durations([...hours.slice(0, 18), -5], { unrecorded: 0, waiting: 0 })).toMatchObject({ p95Hours: null, measured: 18, unrecorded: 1 });
  });
});
