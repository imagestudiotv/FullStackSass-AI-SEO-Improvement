import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, articles, platformControls, platformUsageEvents, serviceSpendLimits, serviceSpendNotices, usageEvents } from "@/lib/db/schema";
import { lowerCostOn } from "@/lib/articles/lower-cost";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** Admin > Spending: the figures, the limits an administrator sets, and the costs of one page of articles. */

const state = vi.hoisted(() => ({ db: null as unknown, selects: 0 }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, {
    get: (_t, p) => {
      if (p === "select") state.selects += 1;
      return Reflect.get(state.db as object, p);
    },
  }),
}));
const guard = vi.hoisted(() => ({ requireAdmin: vi.fn(async () => ({ email: "ops@repget.test" })), adminEmails: () => ["ops@repget.test"] }));
vi.mock("@/lib/admin/guard", () => guard);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const jobs = vi.hoisted(() => ({ queue: vi.fn(async () => true) }));
vi.mock("@/inngest/send", () => ({ queueJob: jobs.queue }));

import { articleCosts, oneArticleCost, websiteSetupCost } from "./article-costs";
import { addLowerCostWebsite, getLowerCostControl, setLowerCostMode } from "./lower-cost";
import { setServiceLimit } from "./spending";
import { getSpending } from "./spending-data";

let test: TestDb;
let site: { orgId: string; websiteId: string };
const NOW = new Date("2026-12-18T10:00:00Z");
const YESTERDAY = new Date("2026-12-17T10:00:00Z");
const NOVEMBER = new Date("2026-11-25T10:00:00Z");

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  site = await seedWebsite(test);
});
beforeEach(async () => {
  for (const table of [usageEvents, platformUsageEvents, serviceSpendLimits, serviceSpendNotices, articles, adminAuditLog, platformControls]) await test.db.delete(table);
  jobs.queue.mockClear();
});

const used = (provider: string, purpose: string | null, costUsd: string | null, createdAt = NOW, more: Record<string, unknown> = {}) =>
  test.db.insert(usageEvents).values({
    organizationId: site.orgId, websiteId: site.websiteId, kind: provider === "image" ? "image" : "llm", provider, costUsd, createdAt, metadata: { ...(purpose ? { purpose } : {}), ...more },
  });
const article = async (bodyHtml: string | null = "<p>Text</p>") =>
  (await test.db.insert(articles).values({ websiteId: site.websiteId, title: "A guide", status: bodyHtml ? "draft" : "failed", bodyHtml }).returning({ id: articles.id }))[0]!.id;

describe("what the services cost", () => {
  it("by service, for today, the month and 30 days, and what it was for", async () => {
    await used("anthropic", "article_body", "0.30");
    await used("anthropic", "article_body", "0.20", YESTERDAY);
    await used("anthropic", "chat_reply", "0.10", NOVEMBER);
    await used("image", "article_header", "0.20");
    await used("anthropic", "article_evidence_check", null);
    await test.db.insert(platformUsageEvents).values({ kind: "llm", provider: "anthropic", purpose: "blog_write", costUsd: "1", createdAt: NOW });
    // RepGet's own crawler is no service, whatever it records.
    await used("internal", "crawl", "0");

    const spending = await getSpending(NOW);
    expect(spending.limitsReady).toBe(true);
    const claude = spending.services.find((one) => one.service === "anthropic")!;
    expect(claude.spent.today).toBeCloseTo(1.3);
    expect(claude.spent.month).toBeCloseTo(1.5);
    expect(claude.spent.last30).toBeCloseTo(1.6);
    expect(claude.unknownCalls).toBe(1);
    expect(Object.fromEntries(claude.uses.map((row) => [row.use, Number(row.last30.toFixed(2))]))).toEqual({ blog: 1, article_words: 0.5, chat: 0.1 });
    expect(spending.services.find((one) => one.service === "openai")!.spent.today).toBeCloseTo(0.2);
    expect(spending.services.map((one) => one.service)).not.toContain("replicate");
    expect(spending.total.today).toBeCloseTo(1.5);
  });

  it("divides everything spent on articles by the ones written, failed ones included in the cost only", async () => {
    const [done, failed] = [await article(), await article(null)];
    await used("anthropic", "article_body", "0.60", NOW, { articleId: done });
    await used("image", "article_header", "0.20", NOW, { articleId: done });
    await used("anthropic", "article_banner_text", "0.05", NOW, { articleId: done });
    await used("anthropic", "article_body", "0.40", NOW, { articleId: failed });
    const { average } = await getSpending(NOW);
    expect(average.articles).toBe(1);
    expect(average.perArticle!.words).toBeCloseTo(1);
    expect(average.perArticle!.images).toBeCloseTo(0.2);
    expect(average.perArticle!.banners).toBeCloseTo(0.05);
  });

  it("says that a provider refuses, until it answers a paid call again", async () => {
    await test.db.insert(serviceSpendNotices).values({ service: "anthropic", kind: "provider_limit", period: "2026-12-18", detail: "usage limit reached", claimedAt: YESTERDAY, lastSeenAt: new Date("2026-12-18T09:00:00Z"), createdAt: YESTERDAY });
    const refused = async () => (await getSpending(NOW)).services.find((one) => one.service === "anthropic")!.refused;
    expect(await refused()).toMatchObject({ detail: "usage limit reached" });
    await used("anthropic", "article_body", "0.10", new Date("2026-12-18T09:30:00Z"));
    expect(await refused()).toBeNull();
  });
});

describe("setting a limit", () => {
  it("saves it, records who did it, and lets waiting articles look again", async () => {
    expect(await setServiceLimit({ service: "anthropic", daily: "$25", monthly: "400,50" })).toEqual({ ok: true, data: { dailyUsd: 25, monthlyUsd: 400.5 } });
    expect(await test.db.select().from(serviceSpendLimits)).toMatchObject([{ service: "anthropic", dailyUsd: "25.00", monthlyUsd: "400.50", updatedBy: "ops@repget.test" }]);
    expect(await test.db.select().from(adminAuditLog)).toMatchObject([{ action: "spending.limit_changed", actorEmail: "ops@repget.test", targetId: "anthropic", summary: "Anthropic (Claude): daily $25.00, monthly $400.50" }]);
    expect(jobs.queue).toHaveBeenCalledWith({ name: "spending/limits.changed", data: { service: "anthropic" } });

    // Empty again: no limit.
    expect(await setServiceLimit({ service: "anthropic", daily: "", monthly: " " })).toEqual({ ok: true, data: { dailyUsd: null, monthlyUsd: null } });
    expect((await getSpending(new Date())).services.find((one) => one.service === "anthropic")!.states).toEqual([]);
  });

  it.each([
    ["an unknown service", { service: "mailer", daily: "5", monthly: "" }],
    ["no amount", { service: "openai", daily: "a lot", monthly: "" }],
    ["zero", { service: "openai", daily: "0", monthly: "" }],
    ["a negative amount", { service: "openai", daily: "-5", monthly: "" }],
    ["a day above its month", { service: "openai", daily: "50", monthly: "10" }],
  ])("refuses %s", async (_name, input) => {
    expect(await setServiceLimit(input)).toMatchObject({ ok: false });
    expect(await test.db.select().from(serviceSpendLimits)).toHaveLength(0);
  });

  it("asks for an administrator", async () => {
    guard.requireAdmin.mockRejectedValueOnce(new Error("not an administrator"));
    await expect(setServiceLimit({ service: "openai", daily: "5", monthly: "" })).rejects.toThrow("not an administrator");
    expect(await test.db.select().from(serviceSpendLimits)).toHaveLength(0);
  });
});

describe("the cost of articles", () => {
  it("reads a whole page in one query, and has no entry for one without records", async () => {
    const [first, second, old] = [await article(), await article(), await article()];
    await used("anthropic", "article_body", "0.30", NOW, { articleId: first, runId: "r1" });
    await used("image", "article_header", "0.20", NOW, { articleId: first, runId: "r1" });
    await used("anthropic", "article_body", "0.40", NOW, { articleId: second, runId: "r2" });
    const before = state.selects;
    const costs = await articleCosts([first, second, old].map((id) => ({ id, status: "draft", hasText: true })));
    expect(state.selects - before).toBe(1);
    expect(costs.get(first)!.total.measuredUsd).toBeCloseTo(0.5);
    expect(costs.get(second)!.total.measuredUsd).toBeCloseTo(0.4);
    expect(costs.has(old)).toBe(false);
    expect(await oneArticleCost({ id: old, status: "draft", hasText: true })).toBeNull();
  });

  it("keeps the website's setup apart", async () => {
    await used("anthropic", "keyword_clustering", "0.07", NOW, { costBasis: "usage_estimate" });
    await used("anthropic", "article_body", "0.30");
    expect(await websiteSetupCost(site.websiteId)).toMatchObject({ measuredUsd: 0.07 });
  });
});

describe("Lower-cost articles", () => {
  it("is off until changed, and can be on for chosen websites or for all", async () => {
    expect((await getLowerCostControl()).mode).toBe("off");
    expect(await lowerCostOn(site.websiteId)).toBe(false);
    await setLowerCostMode("chosen");
    expect(await lowerCostOn(site.websiteId)).toBe(false);
    expect(await addLowerCostWebsite(site.websiteId)).toMatchObject({ ok: true, data: { status: "added" } });
    expect(await lowerCostOn(site.websiteId)).toBe(true);
    await setLowerCostMode("off");
    expect(await lowerCostOn(site.websiteId)).toBe(false);
    await setLowerCostMode("all");
    expect(await lowerCostOn("5b0c0c8e-2f0a-4a59-9d53-6f9f3f0f1a11")).toBe(true);
    expect(await test.db.select().from(adminAuditLog)).toHaveLength(4);
    // The keys are its own: Safer articles is not touched.
    const keys = (await test.db.select({ key: platformControls.key }).from(platformControls)).map((row) => row.key);
    expect(keys.every((key) => key.startsWith("lower_cost:"))).toBe(true);
  });
});
