import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, agencyWorkspaces, articles, calendarItems, pipelineEvents, spendReservations, subscriptions, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** Websites without an article that nothing happens for any more: the team is told once, and can try again. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn() } }));
const guard = vi.hoisted(() => ({ requireAdmin: vi.fn(async () => ({ email: "ops@repget.test" })), adminEmails: vi.fn(() => ["ops@repget.test"]) }));
vi.mock("@/lib/admin/guard", () => guard);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const mail = vi.hoisted(() => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email/send", () => mail);

import { retryFirstPlan } from "@/lib/admin/first-plan-retry";

import { FIRST_PLAN_ATTEMPTS, FIRST_PLAN_WINDOW_MS, planFirstIfDue, researchRuns } from "./first-plan";
import { GAVE_UP_ACTION, reportWebsitesWithoutArticle } from "./first-plan-alert";
import { researchSiteKey } from "./research-job";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  mail.sendEmail.mockReset();
  mail.sendEmail.mockResolvedValue({ ok: true, id: "mail" });
});

const set = (websiteId: string, values: Partial<typeof websites.$inferInsert>) => test.db.update(websites).set(values).where(eq(websites.id, websiteId));
const alerts = (websiteId: string) => test.db.select().from(adminAuditLog).where(and(eq(adminAuditLog.action, GAVE_UP_ACTION), eq(adminAuditLog.targetId, websiteId)));
/** Every research run it makes by itself is used, hours ago. */
async function gaveUp() {
  const site = await seedWebsite(test);
  const at = new Date(Date.now() - 5 * 3600_000);
  await test.db.insert(spendReservations).values(
    Array.from({ length: FIRST_PLAN_ATTEMPTS }, () => ({ key: researchSiteKey(site.websiteId), operation: "keywords.research", websiteId: site.websiteId, state: "consumed", limitValue: 3, countedAt: at, createdAt: at })),
  );
  return site;
}
/** Added, and its plan started, longer ago than the sweep looks. */
async function agedOut(days = 15) {
  const site = await seedWebsite(test);
  const at = new Date(Date.now() - days * 86_400_000);
  await set(site.websiteId, { createdAt: at });
  await test.db.update(subscriptions).set({ createdAt: at, currentPeriodStart: at }).where(eq(subscriptions.websiteId, site.websiteId));
  return site;
}

describe("reportWebsitesWithoutArticle", () => {
  it("tells the team once about each website nothing happens for, and about no other", async () => {
    expect(FIRST_PLAN_WINDOW_MS).toBe(14 * 86_400_000);
    const exhausted = await gaveUp();
    const old = await agedOut();
    const emptied = await seedWebsite(test);
    await test.db.insert(calendarItems).values({ websiteId: emptied.websiteId, title: "Removed", status: "skipped" });
    await set(emptied.websiteId, { generationMode: "automatic" });
    const died = await seedWebsite(test, { status: null });
    await set(died.websiteId, { status: "crawling", updatedAt: new Date(Date.now() - 2 * 3600_000) });

    // On its way, the customer's own choice, an agency's, long gone, deleted since, or failed only a moment ago.
    const fresh = await seedWebsite(test);
    const noPlan = await seedWebsite(test, { status: null });
    const agency = await gaveUp();
    await test.db.insert(agencyWorkspaces).values({ organizationId: agency.orgId });
    const ancient = await agedOut(60);
    const written = await agedOut();
    await test.db.insert(articles).values({ websiteId: written.websiteId, title: "Written", status: "draft", bodyHtml: "<p>x</p>" });
    const deleted = await agedOut();
    await test.db.insert(spendReservations).values({ key: `articles:${deleted.websiteId}`, operation: "article.generate", websiteId: deleted.websiteId, subjectId: randomUUID(), state: "consumed", limitValue: 30 });
    const justFailed = await seedWebsite(test);
    await set(justFailed.websiteId, { status: "failed", updatedAt: new Date() });

    const told = await reportWebsitesWithoutArticle();
    expect([...told].sort()).toEqual([exhausted, old, emptied, died].map((site) => site.websiteId).sort());
    for (const site of [fresh, noPlan, agency, ancient, written, deleted, justFailed]) expect(await alerts(site.websiteId)).toHaveLength(0);
    expect(await reportWebsitesWithoutArticle()).toEqual([]);
    expect(mail.sendEmail).toHaveBeenCalledTimes(4);
  });

  it("sends it again after a failed send, and records it only once it went out", async () => {
    const { websiteId } = await gaveUp();
    mail.sendEmail.mockResolvedValue({ ok: false, error: "provider down" });
    expect(await reportWebsitesWithoutArticle()).toEqual([]);
    expect(await reportWebsitesWithoutArticle()).toEqual([]);
    expect(await alerts(websiteId)).toHaveLength(0);
    expect(await test.db.select({ code: pipelineEvents.code }).from(pipelineEvents).where(eq(pipelineEvents.websiteId, websiteId))).toEqual([{ code: "team_alert_failed" }]);

    mail.sendEmail.mockResolvedValue({ ok: true, id: "mail" });
    expect(await reportWebsitesWithoutArticle()).toEqual([websiteId]);
    expect(await alerts(websiteId)).toHaveLength(1);
  });
});

describe("retryFirstPlan", () => {
  it("starts one more run after the automatic ones gave up, once, without resetting the attempts", async () => {
    const { websiteId } = await gaveUp();
    expect(await planFirstIfDue(websiteId)).toBe("gave_up");
    expect(await retryFirstPlan(websiteId)).toEqual({ ok: true, data: { started: true } });
    expect(await retryFirstPlan(websiteId)).toEqual({ ok: true, data: { started: false } });
    expect((await researchRuns(websiteId)).spent).toBe(FIRST_PLAN_ATTEMPTS + 1);
    const logged = await test.db.select().from(adminAuditLog).where(and(eq(adminAuditLog.action, "website.first_plan_retried"), eq(adminAuditLog.targetId, websiteId)));
    expect(logged).toMatchObject([{ actorEmail: "ops@repget.test", detail: { attemptsBefore: FIRST_PLAN_ATTEMPTS } }]);
    // No article of the customer's plan is used for it.
    expect(await test.db.select().from(spendReservations).where(eq(spendReservations.key, `articles:${websiteId}`))).toHaveLength(0);

    await set(websiteId, { status: "ready" });
    expect(await planFirstIfDue(websiteId)).toBe("gave_up");
  });

  it("refuses without a plan, with a topic still to write, for a website that is gone, and for anybody else", async () => {
    const noPlan = await seedWebsite(test, { status: null });
    const planned = await seedWebsite(test);
    await test.db.insert(calendarItems).values({ websiteId: planned.websiteId, title: "A topic" });
    for (const id of [noPlan.websiteId, planned.websiteId, randomUUID(), "not-an-id"]) expect(await retryFirstPlan(id)).toMatchObject({ ok: false });
    guard.requireAdmin.mockRejectedValueOnce(new Error("not an admin"));
    await expect(retryFirstPlan(planned.websiteId)).rejects.toThrow("not an admin");
  });
});
