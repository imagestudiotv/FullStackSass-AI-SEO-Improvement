import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, articles, audits, creditLedger, creditSettings, freePlanAccounts, freePlanEvents, pipelineEvents, plans, subscriptions, usageEvents, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The Free plan (Daniel, 2026-11-19) on a real in-process database: starting
 * it (idempotent, one per workspace / website / domain, a confirmed email,
 * the launch cap), its limits, what stays locked, and the AI cost
 * protection - the per-account monthly cap and the day's kill switch.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
// The format is read by a model call (lib/articles/format.ts): none here, a plain guide.
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: async () => ({ format: "guide", minItems: null, basis: "keyword", results: 0 }),
}));
// Free closed for new customers on 2026-12-19 (free-plan-closed.test.ts). These are its rules for those who have it, and while it is open.
vi.mock("@/lib/plans/free-plan", async (original) => ({ ...(await original<object>()), FREE_PLAN_CLOSED: false }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
async function contextFor(websiteId: string) {
  const db = state.db as TestDb["db"];
  const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
  return { site, orgId: site.organizationId, ownerOrgId: site.organizationId, userId: "owner", access: "owner" as const };
}
vi.mock("@/lib/tenant", () => ({ requireWebsite: vi.fn(contextFor) }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async (id: string) => ({ ok: true, context: await contextFor(id) })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin: async () => ({ email: "admin@repget.test" }) }));
vi.mock("@/lib/i18n/app-locale", async () => {
  const { getMessages } = await import("@/lib/i18n/messages");
  return { getAppMessages: async () => ({ t: getMessages("en"), locale: "en" }) };
});
const inngestMock = vi.hoisted(() => ({
  send: vi.fn(),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { messages: { create: vi.fn() } },
  isAiConfigured: () => true,
  MODELS: { GENERATION: "claude-sonnet-5", EXTRACTION: "claude-haiku-4-5" },
}));

import { requeueArticle } from "@/inngest/functions/generate-article";
import { writeArticleAnyway, writeAnywayPreview, writeWebsiteAnyway } from "@/lib/admin/write-anyway";
import { ensureMonthlyCredits } from "@/lib/backlinks/credits";
import { listPlans } from "@/lib/billing";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { startAudit } from "@/lib/audit/actions";
import { budgetFor, optionalWorkAllowed, websiteCostBreakdown } from "@/lib/articles/article-budget-server";
import { freePerDayFor } from "@/lib/chat/quota";
import { setFreeFlowEnabled } from "@/lib/admin/free-plan";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { freeFlowSince } from "@/lib/plans/free-flow-server";
import { runGeoCheck } from "@/lib/geo/actions";
import { socialAccess } from "@/lib/social/accounts";
import { checkLimit } from "@/lib/usage";
import { videoAccess } from "@/lib/video/settings";
import {
  FREE_PLAN,
  FREE_PLAN_LOCKED,
  FREE_PLAN_PAUSED,
  FREE_PLAN_PAUSED_TODAY,
  freePauseNotice,
  freePlanCounter,
  freePlanDisplay,
  freePlanMessage,
  isRetiredFromSale,
  localiseFreePlanMessage,
} from "./free-plan";
import {
  FREE_CAP_OVERRIDE_EXTRA_CENTS,
  FREE_PLAN_CAP_KEY,
  freeCapOverrideKey,
  freePlanDaySpendCents,
  freePlanPause,
  freePlanWebsiteIds,
  grantFreeCapOverride,
  isFreePlanWebsite,
  mayCheckoutTier,
  readFreePlanCap,
  recordFreePlanEvent,
  startFreePlan,
} from "./free-plan-server";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: [] });
  // Every test starts with no Free accounts and no cap setting, so counts are its own.
  await test.db.delete(freePlanAccounts);
  await test.db.delete(creditSettings);
  await test.db.delete(usageEvents);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** A workspace with one website and no plan. */
async function unpaidSite(domain?: string) {
  const { orgId, websiteId } = await seedWebsite(test, { status: null });
  if (domain) await test.db.update(websites).set({ domain }).where(eq(websites.id, websiteId));
  return { orgId, websiteId };
}

async function startFree(site: { orgId: string; websiteId: string }, emailVerified = true) {
  return startFreePlan({ organizationId: site.orgId, userId: null, websiteId: site.websiteId, emailVerified });
}

describe("starting Free", () => {
  it("needs a confirmed email", async () => {
    const site = await unpaidSite();
    expect(await startFree(site, false)).toEqual({ ok: false, reason: "email_unverified" });
    expect(await isFreePlanWebsite(site.websiteId)).toBe(false);
  });

  it("starts once, and a second press answers ok without a second row (idempotent)", async () => {
    const site = await unpaidSite();
    expect(await startFree(site)).toEqual({ ok: true, alreadyStarted: false });
    expect(await startFree(site)).toEqual({ ok: true, alreadyStarted: true });
    const rows = await test.db.select().from(freePlanAccounts).where(eq(freePlanAccounts.organizationId, site.orgId));
    expect(rows).toHaveLength(1);
    expect(await isFreePlanWebsite(site.websiteId)).toBe(true);
  });

  it("covers one website per workspace", async () => {
    const site = await unpaidSite();
    await startFree(site);
    const [second] = await test.db
      .insert(websites)
      .values({ organizationId: site.orgId, url: "https://second.example", domain: "second.example", status: "ready" })
      .returning();
    expect(await startFree({ orgId: site.orgId, websiteId: second.id })).toEqual({ ok: false, reason: "other_website" });
  });

  it("refuses a domain already on another Free account, www or not", async () => {
    const domain = `shop-${randomUUID().slice(0, 8)}.example`;
    await startFree(await unpaidSite(domain));
    expect(await startFree(await unpaidSite(`www.${domain.toUpperCase()}`))).toEqual({ ok: false, reason: "domain_taken" });
  });

  it("refuses a website that already pays, and a website of another workspace", async () => {
    const paid = await seedWebsite(test, { status: "active" });
    expect(await startFree(paid)).toEqual({ ok: false, reason: "has_plan" });
    const other = await unpaidSite();
    expect(await startFreePlan({ organizationId: other.orgId, userId: null, websiteId: paid.websiteId, emailVerified: true })).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("stops at the cap: the next sign-up gets no Free allowance", async () => {
    await test.db.insert(creditSettings).values({ key: FREE_PLAN_CAP_KEY, value: 2 });
    expect(await readFreePlanCap()).toBe(2);
    expect((await startFree(await unpaidSite())).ok).toBe(true);
    expect((await startFree(await unpaidSite())).ok).toBe(true);
    const late = await unpaidSite();
    expect(await startFree(late)).toEqual({ ok: false, reason: "full" });
    expect((await checkLimit(late.websiteId, "articles")).reason).toBe("no_active_plan");
  });

  it("takes the cap from FREE_PLAN_CAP when no administrator set one, else 500", async () => {
    expect(await readFreePlanCap()).toBe(500);
    vi.stubEnv("FREE_PLAN_CAP", "120");
    expect(await readFreePlanCap()).toBe(120);
  });

  it("moves to a new website when the Free one was deleted, without taking another spot", async () => {
    const site = await unpaidSite();
    await startFree(site);
    await test.db.delete(websites).where(eq(websites.id, site.websiteId));
    const [next] = await test.db
      .insert(websites)
      .values({ organizationId: site.orgId, url: "https://next.example", domain: `next-${randomUUID().slice(0, 6)}.example`, status: "ready" })
      .returning();
    expect(await startFree({ orgId: site.orgId, websiteId: next.id })).toEqual({ ok: true, alreadyStarted: false });
    expect(await test.db.select().from(freePlanAccounts).where(eq(freePlanAccounts.organizationId, site.orgId))).toHaveLength(1);
  });
});

describe("Free's allowances", () => {
  it("are FREE_PLAN's: 4 articles a month and 10 search terms", async () => {
    const site = await unpaidSite();
    await startFree(site);
    expect(await checkLimit(site.websiteId, "articles")).toMatchObject({ allowed: true, limit: FREE_PLAN.articlesPerMonth, free: true });
    expect(await checkLimit(site.websiteId, "keywords")).toMatchObject({ limit: FREE_PLAN.searchTerms, free: true });
  });

  it("give way to a plan once bought: the subscription's limits, and nothing locked", async () => {
    const site = await unpaidSite();
    await startFree(site);
    const [plan] = await test.db
      .insert(plans)
      .values({ name: "Grow", tier: `test_${randomUUID()}`, priceCents: 14900, articleLimit: 60, keywordLimit: 500, siteLimit: 1, monthlyCredits: 0 })
      .returning();
    await test.db.insert(subscriptions).values({ organizationId: site.orgId, websiteId: site.websiteId, planId: plan.id, status: "trialing", currentPeriodStart: new Date() });
    const limit = await checkLimit(site.websiteId, "keywords");
    expect(limit.limit).toBe(500);
    expect(limit.free).toBeUndefined();
    expect(await isFreePlanWebsite(site.websiteId)).toBe(false);
    expect(await isEntitledToSpend(site.websiteId)).toEqual({ ok: true });
  });

  it("grant no credits: the social posts are a monthly limit of their own (lib/social/social.test.ts), so nothing piles up", async () => {
    const site = await unpaidSite();
    await startFree(site);
    await ensureMonthlyCredits(site.orgId);
    await ensureMonthlyCredits(site.orgId);
    expect(await test.db.select().from(creditLedger).where(eq(creditLedger.organizationId, site.orgId))).toEqual([]);
  });

  it("allow 3 Growth Copilot messages a day, where a paid workspace has 5", async () => {
    const site = await unpaidSite();
    await startFree(site);
    expect(await freePerDayFor(site.orgId)).toBe(FREE_PLAN.copilotPerDay);
    expect(await freePerDayFor((await seedWebsite(test, { status: "active" })).orgId)).toBe(5);
  });
});

describe("what Free may spend on", () => {
  it("writes articles and checks its website, and posts to every platform", async () => {
    const site = await unpaidSite();
    await startFree(site);
    expect(await isEntitledToSpend(site.websiteId, { freeArticles: true })).toEqual({ ok: true });
    expect(await isEntitledToSpend(site.websiteId, { free: true })).toEqual({ ok: true });
    expect((await socialAccess(site.websiteId)).level).toBe("paid");
  });

  it("needs an upgrade for everything else - locked by default - and for AI video", async () => {
    const site = await unpaidSite();
    await startFree(site);
    expect(await isEntitledToSpend(site.websiteId)).toEqual({ ok: false, error: FREE_PLAN_LOCKED });
    expect(await isEntitledToSpend(site.websiteId, { freeArticles: true, free: false })).toEqual({ ok: false, error: FREE_PLAN_LOCKED });
    expect(await videoAccess(site.websiteId)).toBe("none");
  });

  it("runs one limited SEO audit a month", async () => {
    const site = await unpaidSite();
    await startFree(site);
    expect(await startAudit(site.websiteId)).toEqual({ ok: true, data: null });
    await test.db.insert(audits).values({ websiteId: site.websiteId, score: 70 });
    expect(await startAudit(site.websiteId)).toEqual({ ok: false, error: freePlanMessage("auditUsed") });
  });

  it("takes one AI visibility snapshot a month, and only when its owner asks", async () => {
    const site = await unpaidSite();
    await startFree(site);
    const { geoPrompts } = await import("@/lib/db/schema");
    await test.db.insert(geoPrompts).values({ websiteId: site.websiteId, prompt: "best florist in Dublin", active: true });
    expect(await runGeoCheck(site.websiteId)).toEqual({ ok: true, data: null });
    // The second press this month is refused by the slot even before any result is written.
    expect((await runGeoCheck(site.websiteId)).ok).toBe(false);
  });
});

describe("what is left of the budget, for an article being written", () => {
  const now = new Date(Date.UTC(2031, 2, 10, 22, 0));
  async function spent(usd: number) {
    const site = await unpaidSite();
    await startFree(site);
    await test.db.insert(usageEvents).values({ organizationId: site.orgId, websiteId: site.websiteId, kind: "llm", costUsd: usd.toFixed(6), createdAt: now, metadata: { purpose: "article_body", articleId: "gone", costBasis: "usage_estimate" } });
    return site;
  }

  it("is the smaller of the month's and the day's, with when that one starts again", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "2500");
    const { websiteId } = await spent(2.8);
    expect(await budgetFor(websiteId, now)).toEqual({ limited: true, leftUsd: 0.2, limit: "monthly_cap", resetsAt: new Date(Date.UTC(2031, 3, 1)) });
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "290");
    expect(await budgetFor(websiteId, now)).toEqual({ limited: true, leftUsd: 0.1, limit: "daily_budget", resetsAt: new Date(Date.UTC(2031, 2, 11)) });
    await grantFreeCapOverride(websiteId, "admin@repget.test", now);
    expect(await budgetFor(websiteId, now)).toMatchObject({ leftUsd: FREE_CAP_OVERRIDE_EXTRA_CENTS / 100 });
    expect((await websiteCostBreakdown(websiteId, now)).wasted).toEqual({ measuredUsd: 2.8, estimatedUsd: 0, unknownCalls: 0 });
  });

  it("leaves optional work out when it does not fit, recorded once a run; a paid website is never asked to", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "2500");
    const free = await spent(2.9);
    const paid = await seedWebsite(test, { status: "active" });
    const [article] = await test.db.insert(articles).values({ websiteId: free.websiteId, title: "Choosing a frame" }).returning();
    const ask = (websiteId: string, work: "body_picture" | "banner_words") => optionalWorkAllowed({ websiteId, articleId: article.id, runKey: `run-${websiteId}`, work }, now);
    expect(await ask(free.websiteId, "body_picture")).toBe(false);
    expect(await ask(free.websiteId, "body_picture")).toBe(false);
    expect(await ask(free.websiteId, "banner_words")).toBe(true);
    expect(await ask(paid.websiteId, "body_picture")).toBe(true);
    const events = await test.db.select().from(pipelineEvents).where(eq(pipelineEvents.websiteId, free.websiteId));
    expect(events.map(({ stage, code, detail }) => ({ stage, code, detail }))).toEqual([{ stage: "budget", code: "optional_work_skipped", detail: { work: "body_picture", leftCents: 10, limit: "monthly_cap" } }]);
  });

  it("tells the customer which limit stopped an article and from which day to try again", () => {
    const later = new Date(Date.UTC(2031, 3, 1));
    expect(freePauseNotice(FREE_PLAN_PAUSED, now, now)?.body).toContain("1 April 2031");
    expect(freePauseNotice(FREE_PLAN_PAUSED_TODAY, now, now, "de")?.body).toContain("11. März 2031");
    expect(freePauseNotice(FREE_PLAN_PAUSED, now, later)?.body).toContain("try again now");
    expect(freePauseNotice("Provider timed out", now, now)).toBeNull();
  });
});

describe("the AI cost protection", () => {
  /** A recorded AI cost; without a website, as a deleted website's rows are. */
  async function spend(orgId: string, usd: number, at = new Date(), websiteId: string | null = null) {
    await test.db.insert(usageEvents).values({ organizationId: orgId, websiteId, kind: "llm", costUsd: usd.toFixed(6), createdAt: at });
  }

  /** A workspace paying for one website, with a second website on Free. */
  async function paidAndFree() {
    const paid = await seedWebsite(test, { status: "active" });
    const [second] = await test.db
      .insert(websites)
      .values({ organizationId: paid.orgId, url: "https://side.example", domain: `side-${randomUUID().slice(0, 8)}.example`, status: "ready" })
      .returning();
    const free = { orgId: paid.orgId, websiteId: second.id };
    expect(await startFree(free)).toEqual({ ok: true, alreadyStarted: false });
    return { paid, free };
  }

  it("counts the Free website's own spend, not the paid website's beside it in the same workspace", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "100000");
    const { paid, free } = await paidAndFree();
    await spend(paid.orgId, 40, new Date(), paid.websiteId);
    // Rows with no website left (a deleted one) are not Free's either while the workspace pays: they may be the paid one's.
    await spend(paid.orgId, 40);
    expect(await freePlanPause(free.websiteId)).toEqual({ paused: false });
    expect(await isEntitledToSpend(free.websiteId, { freeArticles: true })).toEqual({ ok: true });
    await spend(free.orgId, 3, new Date(), free.websiteId);
    expect(await freePlanPause(free.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });
    expect(await isEntitledToSpend(paid.websiteId)).toEqual({ ok: true });
  });

  it("counts the Free website of a workspace that pays for another in the day's budget, and only it", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "100000");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "500");
    const { paid, free } = await paidAndFree();
    await spend(paid.orgId, 100, new Date(), paid.websiteId);
    expect(await freePlanDaySpendCents()).toBe(0);
    await spend(free.orgId, 5, new Date(), free.websiteId);
    expect(await freePlanDaySpendCents()).toBe(500);
    expect(await isEntitledToSpend(free.websiteId, { freeArticles: true })).toEqual({ ok: false, error: FREE_PLAN_PAUSED_TODAY });
  });

  it("keeps a deleted Free website's month: starting Free on a new website does not reset the cap", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "100000");
    const site = await unpaidSite();
    await startFree(site);
    await spend(site.orgId, 3.5, new Date(), site.websiteId);
    await test.db.delete(websites).where(eq(websites.id, site.websiteId));
    const [next] = await test.db
      .insert(websites)
      .values({ organizationId: site.orgId, url: "https://again.example", domain: `again-${randomUUID().slice(0, 6)}.example`, status: "ready" })
      .returning();
    await startFree({ orgId: site.orgId, websiteId: next.id });
    expect(await freePlanPause(next.id)).toEqual({ paused: true, reason: "monthly_cap" });
  });

  it("pauses one Free workspace at its monthly AI cost cap, not the others", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "100000");
    const heavy = await unpaidSite();
    const light = await unpaidSite();
    await startFree(heavy);
    await startFree(light);
    await spend(heavy.orgId, 2.99, new Date(), heavy.websiteId);
    expect(await freePlanPause(heavy.websiteId)).toEqual({ paused: false });
    await spend(heavy.orgId, 0.02, new Date(), heavy.websiteId);
    expect(await freePlanPause(heavy.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });
    expect(await isEntitledToSpend(heavy.websiteId, { freeArticles: true })).toEqual({ ok: false, error: FREE_PLAN_PAUSED });
    expect(await isEntitledToSpend(light.websiteId, { freeArticles: true })).toEqual({ ok: true });
  });

  it("counts the pictures too: 4 articles' text stays under the cap, with their images it does not", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "100000");
    const { track } = await import("@/lib/usage");
    const { openAiImageCostUsd } = await import("@/lib/images/pricing");
    const site = await unpaidSite();
    await startFree(site);
    // Four articles' writing, about $0.10 each: $0.40.
    for (let i = 0; i < 4; i += 1) await track(site.orgId, { kind: "llm", websiteId: site.websiteId, costUsd: 0.1 });
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: false });
    // Each with a header and three body pictures, as generate-article records them (high quality, 1536x1024, a 300-token prompt).
    const picture = openAiImageCostUsd("gpt-image-2", { input_tokens: 300, output_tokens: 6208, input_tokens_details: { text_tokens: 300, image_tokens: 0 } });
    for (let i = 0; i < 12; i += 1) {
      await track(site.orgId, { kind: "image", websiteId: site.websiteId, provider: "image", costUsd: picture, metadata: { purpose: "article_body_image" } });
    }
    // 0.40 + 12 x 0.18774 = 2.65: still under; a 13th and 14th picture take it past $3.
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: false });
    for (let i = 0; i < 2; i += 1) await track(site.orgId, { kind: "image", websiteId: site.websiteId, provider: "image", costUsd: picture });
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });
    expect(await freePlanDaySpendCents()).toBe(Math.round((0.4 + 14 * picture) * 100));
  });

  it("counts only this month's spend toward the cap", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    const site = await unpaidSite();
    await startFree(site);
    await spend(site.orgId, 50, new Date(Date.UTC(2020, 0, 15)), site.websiteId);
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: false });
  });

  it("pauses every Free workspace once all of them together reach the day's budget", async () => {
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "500");
    const a = await unpaidSite();
    const b = await unpaidSite();
    await startFree(a);
    await startFree(b);
    await spend(a.orgId, 2.5, new Date(), a.websiteId);
    await spend(b.orgId, 2.5, new Date(), b.websiteId);
    expect(await freePlanPause(b.websiteId)).toEqual({ paused: true, reason: "daily_budget" });
    // A paying workspace's spend is not Free spend, and it is never paused.
    const paid = await seedWebsite(test, { status: "active" });
    await spend(paid.orgId, 100);
    expect(await isEntitledToSpend(paid.websiteId)).toEqual({ ok: true });
  });

  it("stops all Free generation when the daily budget is set to 0 (the kill switch)", async () => {
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "0");
    const site = await unpaidSite();
    await startFree(site);
    expect(await isEntitledToSpend(site.websiteId, { freeArticles: true })).toEqual({ ok: false, error: FREE_PLAN_PAUSED_TODAY });
  });

  it("says what is true when paused or out of posts: upgrade, or wait - never that credits help", () => {
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      for (const key of ["paused", "pausedToday", "postsUsed"] as const) {
        expect(freePlanMessage(key, locale)).not.toMatch(/credit|crédit/i);
      }
    }
  });
});

describe("rewriting an article on Free", () => {
  async function article(websiteId: string, status: string) {
    const [row] = await test.db.insert(articles).values({ websiteId, title: "Soft light", targetKeyword: "soft light", status }).returning();
    return row;
  }

  it("is refused for a written article - a rewrite takes no article from the month - while a failed one may be tried again", async () => {
    const site = await unpaidSite();
    await startFree(site);
    const written = await article(site.websiteId, "draft");
    expect(await requeueArticle({ websiteId: site.websiteId, articleId: written.id, status: "queued" })).toEqual({
      ok: false,
      error: freePlanMessage("rewriteLocked"),
    });
    const [unchanged] = await test.db.select().from(articles).where(eq(articles.id, written.id));
    expect(unchanged.status).toBe("draft");
    expect(localiseFreePlanMessage(freePlanMessage("rewriteLocked"), "fr")).toBe(freePlanMessage("rewriteLocked", "fr"));

    const failed = await article(site.websiteId, "failed");
    expect(await requeueArticle({ websiteId: site.websiteId, articleId: failed.id, status: "queued" })).toMatchObject({ ok: true });
  });
});

describe("the Admin switch \"Free 3-article flow\"", () => {
  it("rebuilds the pages that say what Free includes, in every language, and keeps when it was turned", async () => {
    vi.mocked(revalidatePath).mockClear();
    expect(await setFreeFlowEnabled(true)).toEqual({ ok: true });
    const paths = vi.mocked(revalidatePath).mock.calls.map(([path]) => path);
    for (const path of ["/", "/pricing", "/ai-blog-writer", "/it", "/it/pricing", "/it/ai-blog-writer", "/de", "/ro/pricing"]) expect(paths).toContain(path);
    expect((await freeFlowSince())!.getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(await setFreeFlowEnabled(false)).toEqual({ ok: true });
    expect(await freeFlowSince()).toBeNull();
  });
});

describe("Launch, retired from sale", () => {
  it("leaves the plans on sale, while its subscribers may still switch billing period on it", async () => {
    const tag = randomUUID().slice(0, 6);
    const [launch] = await test.db
      .insert(plans)
      .values({ name: "Launch", tier: "launch", interval: `month_${tag}`, priceCents: 9900, articleLimit: 30, keywordLimit: 300, siteLimit: 3, monthlyCredits: 250, isActive: true })
      .returning();
    expect((await listPlans()).some((plan) => plan.tier === "launch")).toBe(false);
    expect(isRetiredFromSale("launch")).toBe(true);

    const newcomer = await unpaidSite();
    expect(await mayCheckoutTier(newcomer.websiteId, "launch")).toBe(false);
    expect(await mayCheckoutTier(newcomer.websiteId, "grow")).toBe(true);

    const subscriber = await unpaidSite();
    await test.db.insert(subscriptions).values({ organizationId: subscriber.orgId, websiteId: subscriber.websiteId, planId: launch.id, status: "active" });
    expect(await mayCheckoutTier(subscriber.websiteId, "launch")).toBe(true);
    await test.db.delete(subscriptions).where(eq(subscriptions.planId, launch.id));
    await test.db.delete(plans).where(eq(plans.id, launch.id));
  });
});

describe("the Free card's data (shared by every surface)", () => {
  it("is the card's words and figures, in every language", () => {
    const card = freePlanDisplay("en", freePlanCounter(430, 500));
    expect(card).toMatchObject({ name: "Free", price: "€0", priceCents: 0, cta: "Start Free · No card required" });
    expect(card.features[0]).toBe("**4 AI SEO articles** per month");
    expect(card.counter).toMatchObject({ taken: 430, cap: 500, percent: 86, full: false, text: "430 / 500 free spots taken" });
    for (const locale of ["es", "fr", "it", "de", "ro"] as const) {
      expect(freePlanDisplay(locale).features).toHaveLength(7);
      expect(freePlanDisplay(locale).features.join(" ")).not.toContain("{");
    }
  });

  it("says three articles in all while the Free 3-article flow is on, and today's words while it is off", () => {
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      const off = freePlanDisplay(locale);
      const on = freePlanDisplay(locale, null, true);
      expect(off.articles).toEqual({ count: 4, caption: null });
      expect(freePlanDisplay(locale, null, false)).toEqual(off);
      expect(on.articles).toEqual({ count: 3, caption: DEC16_FREE_FLOW[locale].homeArticles });
      expect(on.features[0]).toMatch(/^\*\*3 /);
      expect(on.features[0]).not.toBe(off.features[0]);
      expect(on.features.slice(1)).toEqual(off.features.slice(1));
      expect(on.features.join(" ")).not.toContain("{");
    }
    expect(freePlanDisplay("en", null, true).features[0]).toBe("**3 AI SEO articles** in total");
  });

  it("says the spots are taken at the cap and sends the button to the paid plans' free trial", () => {
    const card = freePlanDisplay("en", freePlanCounter(500, 500));
    expect(card.counter?.full).toBe(true);
    expect(card.cta).toBe("Start a 3-day free trial");
    expect(card.ctaHref).toContain("plan%3Dgrow");
    expect(card.fullNote).toContain("3-day free trial");
  });

  it("puts a server's English Free line into the reader's language", () => {
    expect(localiseFreePlanMessage(freePlanMessage("auditUsed"), "de")).toBe(freePlanMessage("auditUsed", "de"));
    expect(localiseFreePlanMessage("Something else", "de")).toBe("Something else");
  });
});


describe("Admin -> Free plan launch", () => {
  it("counts signups, milestones, upgrade clicks and spend, and sets the cap without a deploy", async () => {
    const { getFreePlanLaunch, setFreePlanCap } = await import("@/lib/admin/free-plan");
    const { freePlanEvents, usageEvents: usage } = await import("@/lib/db/schema");
    const a = await unpaidSite();
    const b = await unpaidSite();
    await startFree(a);
    await startFree(b);
    await test.db.insert(usage).values({ organizationId: a.orgId, websiteId: a.websiteId, kind: "llm", costUsd: "1.250000" });
    await test.db.insert(freePlanEvents).values({ organizationId: b.orgId, kind: "upgrade_click", source: "indicator" });

    const data = await getFreePlanLaunch();
    expect(data.taken).toBe(2);
    expect(data.cap).toBe(500);
    expect(data.launchedAt).not.toBeNull();
    expect(data.totals.spendCents).toBe(125);
    expect(data.totals.averageCents).toBe(63);
    expect(data.totals.upgradeClicks).toBe(1);
    expect(data.totals.supportRequests).toBe(0);
    expect(data.perDay).toHaveLength(30);
    expect(data.accounts.find((row) => row.organizationId === a.orgId)?.spendTotalCents).toBe(125);

    expect(await setFreePlanCap(120)).toEqual({ ok: true });
    expect(await readFreePlanCap()).toBe(120);
    expect((await setFreePlanCap(-1)).ok).toBe(false);
    // The counter is fresh on the homepage and the pricing page, in every language.
    const { revalidatePath } = await import("next/cache");
    const paths = vi.mocked(revalidatePath).mock.calls.map((call) => call[0]);
    expect(paths).toEqual(expect.arrayContaining(["/", "/pricing", "/de", "/de/pricing"]));
  });

  it("puts only the Free website's spend on its row, not a paid website's beside it", async () => {
    const { getFreePlanLaunch } = await import("@/lib/admin/free-plan");
    const paid = await seedWebsite(test, { status: "active" });
    const [side] = await test.db
      .insert(websites)
      .values({ organizationId: paid.orgId, url: "https://side.example", domain: `side-${randomUUID().slice(0, 8)}.example`, status: "ready" })
      .returning();
    await startFree({ orgId: paid.orgId, websiteId: side.id });
    await test.db.insert(usageEvents).values([
      { organizationId: paid.orgId, websiteId: paid.websiteId, kind: "llm", costUsd: "20.000000" },
      { organizationId: paid.orgId, websiteId: side.id, kind: "llm", costUsd: "0.500000" },
    ]);
    const row = (await getFreePlanLaunch()).accounts.find((account) => account.organizationId === paid.orgId);
    expect(row).toMatchObject({ spendTotalCents: 50, spendMonthCents: 50 });
  });

  it("records an upgrade click at most once a minute per workspace and prompt", async () => {
    const site = await unpaidSite();
    await startFree(site);
    const now = new Date("2026-12-03T10:00:00Z");
    const click = (source: string, at: Date) => recordFreePlanEvent({ organizationId: site.orgId, userId: null, kind: "upgrade_click", source }, at);
    await click("indicator", now);
    await click("indicator", new Date(now.getTime() + 10_000));
    await click("videos", new Date(now.getTime() + 10_000));
    await click("indicator", new Date(now.getTime() + 61_000));
    const rows = await test.db.select().from(freePlanEvents).where(eq(freePlanEvents.organizationId, site.orgId));
    expect(rows.map((row) => row.source).sort()).toEqual(["indicator", "indicator", "videos"]);
  });
});

describe("the Partner Network", () => {
  it("tells a Free website from a paying one in SQL (the exchange's smaller hosting cap, lib/backlinks/matching.ts)", async () => {
    const { onFreePlan } = await import("./free-plan-server");
    const { sql } = await import("drizzle-orm");
    const free = await unpaidSite();
    await startFree(free);
    const paid = await seedWebsite(test, { status: "active" });
    const rows = await test.db
      .select({ id: websites.id, free: sql<boolean>`${onFreePlan(websites.id)}` })
      .from(websites)
      .where(sql`${websites.id} in (${free.websiteId}, ${paid.websiteId})`);
    expect(Object.fromEntries(rows.map((row) => [row.id, row.free]))).toEqual({ [free.websiteId]: true, [paid.websiteId]: false });
  });
});

describe("Write anyway (Admin, Daniel 12 Dec 2026)", () => {
  async function spend(orgId: string, usd: number, websiteId: string, at = new Date()) {
    await test.db.insert(usageEvents).values({ organizationId: orgId, websiteId, kind: "llm", costUsd: usd.toFixed(6), createdAt: at });
  }
  async function cappedFreeSite() {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "100000");
    const site = await unpaidSite();
    await startFree(site);
    await spend(site.orgId, 3.2, site.websiteId);
    return site;
  }
  async function failedArticle(websiteId: string, error = FREE_PLAN_PAUSED) {
    const [row] = await test.db
      .insert(articles)
      .values({ websiteId, title: "AI receptionist", targetKeyword: "ai receptionist", status: "failed", error })
      .returning();
    return row;
  }

  it("lets one capped Free website spend today up to its extra budget, and no other website", async () => {
    const site = await cappedFreeSite();
    const other = await cappedFreeSite();
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });

    expect(await grantFreeCapOverride(site.websiteId, "admin@repget.test")).toEqual({ monthCents: 320, untilCents: 320 + FREE_CAP_OVERRIDE_EXTRA_CENTS });
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: false });
    expect(await isEntitledToSpend(site.websiteId, { freeArticles: true })).toEqual({ ok: true });
    expect(await freePlanPause(other.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });

    // At the ceiling the limit holds again.
    await spend(site.orgId, FREE_CAP_OVERRIDE_EXTRA_CENTS / 100, site.websiteId);
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });
  });

  it("ends at midnight UTC: the next day has no extra budget", async () => {
    vi.stubEnv("FREE_PLAN_MONTHLY_AI_COST_CAP_CENTS", "300");
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "100000");
    const site = await unpaidSite();
    await startFree(site);
    const today = new Date(Date.UTC(2031, 2, 10, 22, 0));
    const tomorrow = new Date(Date.UTC(2031, 2, 11, 1, 0));
    await spend(site.orgId, 3.2, site.websiteId, today);
    await grantFreeCapOverride(site.websiteId, "admin@repget.test", today);
    expect(await freePlanPause(site.websiteId, today)).toEqual({ paused: false });
    expect(await freePlanPause(site.websiteId, tomorrow)).toEqual({ paused: true, reason: "monthly_cap" });
  });

  it("also passes the day's budget for all Free websites, but never the 0 emergency stop", async () => {
    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "300");
    const site = await unpaidSite();
    await startFree(site);
    await spend(site.orgId, 3, site.websiteId);
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: true, reason: "monthly_cap" });
    await grantFreeCapOverride(site.websiteId, "admin@repget.test");
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: false });

    vi.stubEnv("FREE_PLAN_DAILY_AI_BUDGET_CENTS", "0");
    expect(await freePlanPause(site.websiteId)).toEqual({ paused: true, reason: "daily_budget" });
    expect(await writeAnywayPreview(site.websiteId)).toMatchObject({ ok: false });
  });

  it("never lowers a ceiling already set today", async () => {
    const site = await cappedFreeSite();
    const first = await grantFreeCapOverride(site.websiteId, "admin@repget.test");
    const [row] = await test.db.select().from(creditSettings).where(eq(creditSettings.key, freeCapOverrideKey(site.websiteId)));
    await test.db.update(creditSettings).set({ value: first.untilCents + 500 }).where(eq(creditSettings.key, row.key));
    expect((await grantFreeCapOverride(site.websiteId, "admin@repget.test")).untilCents).toBe(first.untilCents + 500);
  });

  it("writes the failed article again, records it in the admin log, and shows the spend in the preview", async () => {
    const site = await cappedFreeSite();
    const failed = await failedArticle(site.websiteId);

    expect(await writeAnywayPreview(site.websiteId)).toMatchObject({
      ok: true,
      data: { monthCents: 320, capCents: 300, extraCents: FREE_CAP_OVERRIDE_EXTRA_CENTS, forcedUntilCents: null },
    });
    expect(await writeArticleAnyway(failed.id)).toMatchObject({ ok: true, data: { queued: true, articleId: failed.id } });
    const [after] = await test.db.select().from(articles).where(eq(articles.id, failed.id));
    expect(after.status).toBe("queued");
    const log = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, failed.id));
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ action: "article.write_anyway", actorEmail: "admin@repget.test" });
  });

  it("from the website's menu writes its newest article that failed on the Free limit", async () => {
    const site = await cappedFreeSite();
    await failedArticle(site.websiteId, "Some other failure");
    const capped = await failedArticle(site.websiteId);
    expect(await writeWebsiteAnyway(site.websiteId)).toMatchObject({ ok: true, data: { queued: true, articleId: capped.id } });
  });

  it("refuses a website that is not on Free, and an article that has not failed", async () => {
    const paid = await seedWebsite(test, { status: "active" });
    expect(await writeWebsiteAnyway(paid.websiteId)).toMatchObject({ ok: false });
    const site = await cappedFreeSite();
    const [draft] = await test.db.insert(articles).values({ websiteId: site.websiteId, title: "Draft", targetKeyword: "draft", status: "draft" }).returning();
    expect(await writeArticleAnyway(draft.id)).toMatchObject({ ok: false });
    expect(await freePlanWebsiteIds([site.websiteId, paid.websiteId])).toEqual(new Set([site.websiteId]));
  });
});
