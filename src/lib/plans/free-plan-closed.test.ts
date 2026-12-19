import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, user } from "@/lib/db/auth-tables";
import { adminAuditLog, freePlanAccounts, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The Free plan closed for new customers (Daniel, 2026-12-19): no way in is
 * left - a press, RepGet's own start, the sweep, an administrator - whatever
 * the launch cap says, and nothing changes for who has Free.
 */

const state = vi.hoisted(() => ({ db: null as unknown, org: "", user: "" }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/inngest/client", () => ({
  inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/email/send", () => ({ sendEmail: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin/guard", async (original) => ({ ...(await original<object>()), requireAdmin: vi.fn(async () => ({ userId: "admin", email: "ops@repget.test" })) }));
vi.mock("@/lib/tenant", () => ({ requireOrg: async () => ({ orgId: state.org, userId: state.user }) }));
vi.mock("@/lib/i18n/app-locale", async () => {
  const { getMessages } = await import("@/lib/i18n/messages");
  return { getAppMessages: async () => ({ locale: "fr", t: getMessages("fr") }) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { firstContentPlan } from "@/inngest/functions/first-content-plan";
import { adminStartFree } from "@/lib/admin/start-free";
import { firstArticleStatus } from "@/lib/articles/first-article-status";
import { checkLimit } from "@/lib/usage";

import { autoFreeBlocker, startFreeAutomatically } from "./auto-free";
import { FREE_PLAN, FREE_PLAN_CLOSED } from "./free-plan";
import { startFreePlanAction } from "./free-plan-actions";
import { freePlanCostLimits, isFreePlanWebsite, startFreePlan } from "./free-plan-server";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

/** An analysed website whose owner confirmed the email address, with no plan. */
async function customer(options: { verified?: boolean } = {}) {
  const site = await seedWebsite(test, { status: null });
  const userId = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@example.test`, emailVerified: options.verified ?? true, createdAt: new Date(), updatedAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: site.orgId, userId, role: "owner", createdAt: new Date() });
  return { ...site, userId };
}
/** One of the customers who started Free before it closed. */
async function existing() {
  const site = await customer();
  await test.db.insert(freePlanAccounts).values({ organizationId: site.orgId, websiteId: site.websiteId, domain: `${site.orgId}.example`, userId: site.userId });
  return site;
}
const start = (site: { orgId: string; websiteId: string; userId: string }, emailVerified = true) =>
  startFreePlan({ organizationId: site.orgId, userId: site.userId, websiteId: site.websiteId, emailVerified });

describe("Free, closed for new customers", () => {
  it("is closed", () => expect(FREE_PLAN_CLOSED).toBe(true));

  it("refuses a press, confirmed or not, though the launch cap has room", async () => {
    const site = await customer();
    expect(await start(site)).toEqual({ ok: false, reason: "closed" });
    expect(await start(site, false)).toEqual({ ok: false, reason: "closed" });
    state.org = site.orgId;
    state.user = site.userId;
    expect(await startFreePlanAction(site.websiteId)).toEqual({
      ok: false,
      reason: "closed",
      error: "Le forfait Free est fermé aux nouveaux comptes. Starter, Grow et Scale commencent par un essai gratuit de 3 jours.",
    });
    expect(await isFreePlanWebsite(site.websiteId)).toBe(false);
  });

  it("is not started by RepGet: at the end of the analysis, by the sweep, or for an administrator", async () => {
    const site = await customer();
    const unfinished = await customer({ verified: false });
    expect(await startFreeAutomatically(site.websiteId)).toBe("closed");
    expect(await startFreeAutomatically(unfinished.websiteId)).toBe("closed");
    expect(await autoFreeBlocker(site.websiteId)).toBe("closed");
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const result = await (firstContentPlan as unknown as { handler: (ctx: unknown) => Promise<Record<string, number>> }).handler({ step: { run: (_: string, fn: () => unknown) => fn() }, logger });
    expect(result.free_started).toBeUndefined();

    const refused = await adminStartFree(site.websiteId);
    expect(refused).toMatchObject({ ok: false, error: expect.stringContaining("closed for new customers") });
    expect(await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, site.websiteId))).toHaveLength(0);
    expect(await test.db.select().from(freePlanAccounts).where(eq(freePlanAccounts.organizationId, site.orgId))).toHaveLength(0);
  });

  it("leaves a new website without a plan waiting for its customer to choose one, and says so to the team", async () => {
    const site = await customer();
    expect((await checkLimit(site.websiteId, "articles")).reason).toBe("no_active_plan");
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "no_plan", action: "customer", waiting: false });
  });
});

describe("who started Free before", () => {
  it("keeps it: the allowances, a second press, and the cost limits as they were", async () => {
    const site = await existing();
    expect(await start(site)).toEqual({ ok: true, alreadyStarted: true });
    expect(await start(site, false)).toEqual({ ok: true, alreadyStarted: true });
    expect(await startFreeAutomatically(site.websiteId)).toBe("already_free");
    expect(await checkLimit(site.websiteId, "articles")).toMatchObject({ allowed: true, limit: FREE_PLAN.articlesPerMonth, free: true });
    expect(freePlanCostLimits()).toEqual({ monthlyCapCents: 300, dailyBudgetCents: 2500 });
  });

  it("may move Free to a new website when the Free one was deleted", async () => {
    const site = await existing();
    await test.db.delete(websites).where(eq(websites.id, site.websiteId));
    const [next] = await test.db.insert(websites).values({ organizationId: site.orgId, url: "https://moved-here.example", domain: "moved-here.example", status: "ready" }).returning({ id: websites.id });
    expect(await start({ ...site, websiteId: next.id })).toEqual({ ok: true, alreadyStarted: false });
    expect(await isFreePlanWebsite(next.id)).toBe(true);
  });

  it("has no Free for a second website: that one needs a paid plan", async () => {
    const site = await existing();
    const [second] = await test.db.insert(websites).values({ organizationId: site.orgId, url: "https://second-one.example", domain: "second-one.example", status: "ready" }).returning({ id: websites.id });
    expect(await start({ ...site, websiteId: second.id })).toEqual({ ok: false, reason: "other_website" });
    expect(await startFreeAutomatically(second.id)).toBe("other_website");
  });
});
