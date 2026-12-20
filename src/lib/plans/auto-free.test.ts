import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, user } from "@/lib/db/auth-tables";
import { adminAuditLog, agencyWorkspaces, billingCheckouts, creditSettings, freePlanAccounts, freePlanEvents, spendReservations, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * A new website starts Free by itself when its analysis finishes (owner,
 * 2026-12-02): seven websites between 11 Nov and 1 Dec stopped at the plan
 * step, or were a workspace's extra website, and nothing was ever written.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
// Free closed for new customers on 2026-12-19 (free-plan-closed.test.ts). These are its rules for those who have it, and while it is open.
vi.mock("@/lib/plans/free-plan", async (original) => ({ ...(await original<object>()), FREE_PLAN_CLOSED: false }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const inngestMock = vi.hoisted(() => ({
  send: vi.fn(async () => ({ ids: [] })),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/email/send", () => ({ sendEmail: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/admin/guard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin/guard")>()),
  requireAdmin: vi.fn(async () => ({ userId: "admin", email: "ops@repget.test" })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { firstContentPlan } from "@/inngest/functions/first-content-plan";
import { adminStartFree } from "@/lib/admin/start-free";
import { firstArticleStatus } from "@/lib/articles/first-article-status";
import { sendEmail } from "@/lib/email/send";
import { GAVE_UP_ACTION } from "@/lib/keywords/first-plan-alert";
import { researchSiteKey } from "@/lib/keywords/research-job";
import { autoFreeBlocker, autoStartedFree, startFreeAutomatically } from "./auto-free";
import { isFreePlanWebsite, startFreePlan } from "./free-plan-server";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(freePlanAccounts);
  await test.db.delete(creditSettings);
});
afterEach(() => vi.unstubAllEnvs());

/**
 * A website nobody chose a plan for, analysed. Its owner confirmed the email
 * address unless `verified` is false: an unfinished sign-up (2026-12-08).
 */
async function unpaid(verified = true) {
  const site = await seedWebsite(test, { status: null });
  const userId = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@example.test`, emailVerified: verified, createdAt: new Date(), updatedAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: site.orgId, userId, role: "owner", createdAt: new Date() });
  return { ...site, userId };
}
const researchJobs = async (websiteId: string) =>
  (await test.client.query("select 1 from job_outbox where name = 'website/research.requested' and data ->> 'websiteId' = $1", [websiteId])).rows.length;

describe("startFreeAutomatically", () => {
  it("starts Free for an analysed website with no plan, without asking the code again, once", async () => {
    const site = await unpaid();
    expect(await autoFreeBlocker(site.websiteId)).toBeNull();
    expect(await startFreeAutomatically(site.websiteId)).toBe("started");
    expect(await isFreePlanWebsite(site.websiteId)).toBe(true);
    const [account] = await test.db.select().from(freePlanAccounts).where(eq(freePlanAccounts.websiteId, site.websiteId));
    expect(account.userId).toBe(site.userId);
    const events = await test.db.select().from(freePlanEvents).where(eq(freePlanEvents.organizationId, site.orgId));
    expect(events.map((e) => [e.kind, e.source])).toEqual([["auto_start", site.websiteId]]);
    expect(await autoStartedFree(site.websiteId)).toBe(true);

    expect(await startFreeAutomatically(site.websiteId)).toBe("already_free");
    // The plan step's "Start Free" only goes on: no email code for a Free already started.
    expect(await startFreePlan({ organizationId: site.orgId, userId: site.userId, websiteId: site.websiteId, emailVerified: false })).toEqual({ ok: true, alreadyStarted: true });
  });

  it("still asks the code of a press that would start Free", async () => {
    const site = await unpaid(false);
    expect(await startFreePlan({ organizationId: site.orgId, userId: site.userId, websiteId: site.websiteId, emailVerified: false })).toEqual({ ok: false, reason: "email_unverified" });
  });

  it("never starts over a subscription, a checkout under way, an agency workspace or an unfinished analysis", async () => {
    const paid = await seedWebsite(test);
    expect(await startFreeAutomatically(paid.websiteId)).toBe("has_subscription");
    const ended = await seedWebsite(test, { status: "canceled" });
    expect(await startFreeAutomatically(ended.websiteId)).toBe("has_subscription");

    const paying = await unpaid();
    await test.db.insert(billingCheckouts).values({ organizationId: paying.orgId, websiteId: paying.websiteId, provider: "stripe", status: "open" });
    expect(await startFreeAutomatically(paying.websiteId)).toBe("paying");
    // An hour on, the checkout was left: Free starts.
    await test.db.update(billingCheckouts).set({ createdAt: new Date(Date.now() - 61 * 60 * 1000) }).where(eq(billingCheckouts.websiteId, paying.websiteId));
    expect(await startFreeAutomatically(paying.websiteId)).toBe("started");

    const agency = await unpaid();
    await test.db.insert(agencyWorkspaces).values({ organizationId: agency.orgId });
    expect(await startFreeAutomatically(agency.websiteId)).toBe("agency");

    const reading = await unpaid();
    await test.db.update(websites).set({ status: "crawling" }).where(eq(websites.id, reading.websiteId));
    expect(await startFreeAutomatically(reading.websiteId)).toBe("not_ready");

    for (const site of [paid, ended, agency, reading]) expect(await isFreePlanWebsite(site.websiteId)).toBe(false);
  });

  it("keeps the Free rules: one website per workspace, one account per domain", async () => {
    const first = await unpaid();
    expect(await startFreeAutomatically(first.websiteId)).toBe("started");
    // The same workspace's second website.
    const [second] = await test.db
      .insert(websites)
      .values({ organizationId: first.orgId, url: "https://second-site.example", domain: "second-site.example", status: "ready" })
      .returning({ id: websites.id });
    expect(await autoFreeBlocker(second.id)).toBe("other_website");
    expect(await startFreeAutomatically(second.id)).toBe("other_website");
    expect(await firstArticleStatus(second.id)).toMatchObject({ code: "free_blocked", waiting: false });
  });

  it("is switched off by the admin setting, or by the environment without one", async () => {
    const site = await unpaid();
    await test.db.insert(creditSettings).values({ key: "first_article:auto_free", value: 0 });
    expect(await startFreeAutomatically(site.websiteId)).toBe("off");
    await test.db.delete(creditSettings);
    vi.stubEnv("FIRST_ARTICLE_AUTO_FREE", "off");
    expect(await startFreeAutomatically(site.websiteId)).toBe("off");
    // The admin's "on" wins over the environment.
    await test.db.insert(creditSettings).values({ key: "first_article:auto_free", value: 1 });
    expect(await startFreeAutomatically(site.websiteId)).toBe("started");
  });
});

describe("only once sign-up is finished (owner, 2026-12-08)", () => {
  const sweep = () => {
    const job = firstContentPlan as unknown as { handler: (ctx: unknown) => Promise<Record<string, number>> };
    return job.handler({ step: { run: async (_id: string, fn: () => unknown) => fn() }, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } });
  };

  it("waits while nobody confirmed an email or chose a plan, then the sweep starts it once, after the code", async () => {
    const site = await unpaid(false);
    expect(await startFreeAutomatically(site.websiteId)).toBe("sign_up_unfinished");
    expect(await autoFreeBlocker(site.websiteId)).toBe("sign_up_unfinished");
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "email_unconfirmed", waiting: false });
    await sweep();
    expect(await isFreePlanWebsite(site.websiteId)).toBe(false);
    expect(await researchJobs(site.websiteId)).toBe(0);

    // The code typed (or a Google / code sign-in): the next sweep starts Free and the first plan.
    await test.db.update(user).set({ emailVerified: true }).where(eq(user.id, site.userId));
    expect(await autoFreeBlocker(site.websiteId)).toBeNull();
    await sweep();
    expect(await isFreePlanWebsite(site.websiteId)).toBe(true);
    expect(await researchJobs(site.websiteId)).toBe(1);
    // Exactly once.
    await sweep();
    expect(await researchJobs(site.websiteId)).toBe(1);
    const events = await test.db.select().from(freePlanEvents).where(eq(freePlanEvents.organizationId, site.orgId));
    expect(events.map((e) => e.kind)).toEqual(["auto_start"]);
  });

  it("counts a plan chosen at the plan step: a checkout opened and left starts Free after the hour", async () => {
    const site = await unpaid(false);
    await test.db.insert(billingCheckouts).values({ organizationId: site.orgId, websiteId: site.websiteId, provider: "stripe", status: "open" });
    expect(await startFreeAutomatically(site.websiteId)).toBe("paying");
    await test.db.update(billingCheckouts).set({ createdAt: new Date(Date.now() - 61 * 60 * 1000) }).where(eq(billingCheckouts.websiteId, site.websiteId));
    expect(await startFreeAutomatically(site.websiteId)).toBe("started");
  });

  it("a confirmed teammate is enough for a workspace's website", async () => {
    const site = await unpaid(false);
    const mateId = `user_${randomUUID()}`;
    await test.db.insert(user).values({ id: mateId, name: "Mate", email: `${mateId}@example.test`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
    await test.db.insert(member).values({ id: randomUUID(), organizationId: site.orgId, userId: mateId, role: "member", createdAt: new Date() });
    expect(await startFreeAutomatically(site.websiteId)).toBe("started");
  });

  it("never starts Free by itself for a platform's domain, confirmed or not", async () => {
    for (const domain of ["shopify.com", "my-store.myshopify.com", "facebook.com", "amazon.de"]) {
      const site = await unpaid();
      await test.db.update(websites).set({ domain, url: `https://${domain}` }).where(eq(websites.id, site.websiteId));
      expect(await startFreeAutomatically(site.websiteId)).toBe("platform_domain");
      expect(await autoFreeBlocker(site.websiteId)).toBe("platform_domain");
      expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "free_blocked", waiting: false });
      expect(await isFreePlanWebsite(site.websiteId)).toBe(false);
    }
  });
});

describe("the every-10-minutes sweep", () => {
  it("starts Free for a website analysed with no plan, and its first content plan in the same run", async () => {
    const site = await unpaid();
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "free_starting", waiting: true });
    const job = firstContentPlan as unknown as { handler: (ctx: unknown) => Promise<Record<string, number>> };
    const ctx = { step: { run: async (_id: string, fn: () => unknown) => fn() }, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
    const result = await job.handler(ctx);
    expect(result.free_started).toBeGreaterThanOrEqual(1);
    expect(await isFreePlanWebsite(site.websiteId)).toBe(true);
    expect(await researchJobs(site.websiteId)).toBe(1);
  });
  it("emails the team once when a new website's first content plan gave up", async () => {
    vi.stubEnv("ADMIN_EMAILS", "team@repget.test");
    const site = await unpaid();
    expect(await startFreeAutomatically(site.websiteId)).toBe("started");
    // Three research runs that spent and brought no plan.
    await test.db.insert(spendReservations).values(
      [1, 2, 3].map(() => ({ key: researchSiteKey(site.websiteId), operation: "keywords.research", websiteId: site.websiteId, state: "consumed", limitValue: 3 })),
    );
    const job = firstContentPlan as unknown as { handler: (ctx: unknown) => Promise<Record<string, number>> };
    const ctx = { step: { run: async (_id: string, fn: () => unknown) => fn() }, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } };
    vi.mocked(sendEmail).mockClear();
    await job.handler(ctx);
    await job.handler(ctx);
    const [{ domain }] = await test.db.select({ domain: websites.domain }).from(websites).where(eq(websites.id, site.websiteId));
    const mine = vi.mocked(sendEmail).mock.calls.filter(([email]) => email.subject === `No article yet: ${domain}`);
    expect(mine).toHaveLength(1);
    expect(mine[0][0].to).toBe("team@repget.test");
    const audit = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, site.websiteId));
    expect(audit.map((row) => row.action)).toEqual([GAVE_UP_ACTION]);
  });
});

describe("Admin -> Websites: Start Free now (owner + Daniel, 2026-12-10)", () => {
  it("starts Free for an unconfirmed owner's website, asks for its first content plan, and logs it", async () => {
    const site = await unpaid(false);
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "email_unconfirmed" });
    expect(await adminStartFree(site.websiteId)).toEqual({ ok: true, data: { planning: true } });
    expect(await isFreePlanWebsite(site.websiteId)).toBe(true);
    expect(await researchJobs(site.websiteId)).toBe(1);
    // The plan step still offers the paid plans next to it.
    expect(await autoStartedFree(site.websiteId)).toBe(true);
    const audit = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.targetId, site.websiteId));
    expect(audit.map((row) => [row.action, row.actorEmail])).toEqual([["website.free_started_by_admin", "ops@repget.test"]]);
    // A second press changes nothing.
    expect(await adminStartFree(site.websiteId)).toEqual({ ok: false, error: "Free was not started: It is on Free already." });
  });

  it("keeps every Free rule: not a second Free website in a workspace", async () => {
    const site = await unpaid(false);
    const [other] = await test.db
      .insert(websites)
      .values({ organizationId: site.orgId, url: `https://second-${site.orgId}.example`, domain: `second-${site.orgId}.example`, status: "ready" })
      .returning({ websiteId: websites.id });
    expect(await adminStartFree(site.websiteId)).toMatchObject({ ok: true });
    expect(await adminStartFree(other.websiteId)).toEqual({
      ok: false,
      error: "Free was not started: Its workspace already has another website on Free (one Free website per workspace).",
    });
  });
});
