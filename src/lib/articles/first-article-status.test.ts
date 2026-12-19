import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, user } from "@/lib/db/auth-tables";
import { agencyWorkspaces, articles, calendarItems, creditSettings, freePlanAccounts, spendReservations, websites } from "@/lib/db/schema";
import { FIRST_PLAN_ATTEMPTS, FIRST_PLAN_WINDOW_MS } from "@/lib/keywords/first-plan";
import { researchSiteKey } from "@/lib/keywords/research-job";
import { FREE_FLOW_SWITCH_KEY } from "@/lib/plans/free-flow";
import { FREE_PLAN_PAUSED } from "@/lib/plans/free-plan";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** Why a website has no article, as an administrator is told (client, 2026-11-24). */

const state = vi.hoisted(() => ({ db: null as unknown }));
// Free closed for new customers on 2026-12-19 (free-plan-closed.test.ts). These are its rules for those who have it, and while it is open.
vi.mock("@/lib/plans/free-plan", async (original) => ({ ...(await original<object>()), FREE_PLAN_CLOSED: false }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(), createFunction: vi.fn() } }));

import { firstArticleStatus } from "./first-article-status";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

async function owner(orgId: string, emailVerified: boolean) {
  const id = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id, name: "Owner", email: `${id}@example.test`, emailVerified, createdAt: new Date(), updatedAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: orgId, userId: id, role: "owner", createdAt: new Date() });
  return id;
}
async function free() {
  const site = await seedWebsite(test, { status: null });
  const userId = await owner(site.orgId, true);
  await test.db.insert(freePlanAccounts).values({ organizationId: site.orgId, websiteId: site.websiteId, domain: `${site.orgId}.example`, userId });
  return site;
}
const set = (websiteId: string, values: Partial<typeof websites.$inferInsert>) => test.db.update(websites).set(values).where(eq(websites.id, websiteId));
async function topic(websiteId: string, inDays = 0, article?: Partial<typeof articles.$inferInsert>) {
  const [item] = await test.db
    .insert(calendarItems)
    .values({ websiteId, title: "Topic", status: "planned", scheduledFor: new Date(Date.now() + inDays * 86_400_000) })
    .returning({ id: calendarItems.id });
  if (article) await test.db.insert(articles).values({ websiteId, calendarItemId: item.id, title: "Topic", ...article });
}
const runs = (websiteId: string, states: string[]) =>
  test.db.insert(spendReservations).values(states.map((s) => ({ key: researchSiteKey(websiteId), operation: "keywords.research", websiteId, state: s, limitValue: 3 })));
const code = async (websiteId: string) => (await firstArticleStatus(websiteId))?.code;

describe("firstArticleStatus", () => {
  it("knows nothing about a website that does not exist", async () => {
    expect(await firstArticleStatus(randomUUID())).toBeNull();
  });

  it("says when it has one, or one is being written", async () => {
    const { websiteId } = await free();
    await topic(websiteId, 0, { status: "generating" });
    expect(await code(websiteId)).toBe("writing");
    await test.db.update(articles).set({ status: "draft", bodyHtml: "<p>x</p>" }).where(eq(articles.websiteId, websiteId));
    expect(await firstArticleStatus(websiteId)).toMatchObject({ code: "written", waiting: false });
  });

  it("names the analysis", async () => {
    const { websiteId } = await free();
    await set(websiteId, { status: "crawling" });
    expect(await code(websiteId)).toBe("analysing");
    await set(websiteId, { status: "failed" });
    expect(await firstArticleStatus(websiteId)).toMatchObject({ code: "analysis_failed", waiting: false });
    // Its job died: it does not say "being analysed" for ever.
    await set(websiteId, { status: "crawling", updatedAt: new Date(Date.now() - 3600_000) });
    expect(await firstArticleStatus(websiteId)).toMatchObject({ code: "analysis_failed", waiting: false, action: "retry_analysis" });
  });

  it("with the automatic Free start on (the default), says Free is starting by itself", async () => {
    const none = await seedWebsite(test, { status: null });
    await owner(none.orgId, true);
    expect(await firstArticleStatus(none.websiteId)).toMatchObject({ code: "free_starting", waiting: true });
    // Not before sign-up is finished (2026-12-08): the email is confirmed first.
    const unconfirmed = await seedWebsite(test, { status: null });
    await owner(unconfirmed.orgId, false);
    expect(await firstArticleStatus(unconfirmed.websiteId)).toMatchObject({ code: "email_unconfirmed", waiting: false });
  });

  it("names a plan that was never started, an unconfirmed email and an ended plan", async () => {
    // As before 2026-12-02, with the automatic Free start switched off (lib/plans/auto-free.ts).
    vi.stubEnv("FIRST_ARTICLE_AUTO_FREE", "off");
    const none = await seedWebsite(test, { status: null });
    await owner(none.orgId, true);
    expect(await firstArticleStatus(none.websiteId)).toMatchObject({ code: "no_plan", waiting: false });
    const unconfirmed = await seedWebsite(test, { status: null });
    await owner(unconfirmed.orgId, false);
    expect(await code(unconfirmed.websiteId)).toBe("email_unconfirmed");
    const ended = await seedWebsite(test, { status: "canceled" });
    expect(await code(ended.websiteId)).toBe("plan_inactive");
    vi.unstubAllEnvs();
  });

  it("follows the research: not started, running, waiting for its next try, given up", async () => {
    const { websiteId } = await free();
    expect(await firstArticleStatus(websiteId)).toMatchObject({ code: "research_not_started", waiting: true });
    await set(websiteId, { status: "researching", updatedAt: new Date() });
    expect(await code(websiteId)).toBe("researching");
    await set(websiteId, { status: "ready" });
    await runs(websiteId, ["released"]);
    expect(await firstArticleStatus(websiteId)).toMatchObject({ code: "research_waiting", waiting: true, attempts: { used: 0, of: FIRST_PLAN_ATTEMPTS }, nextTry: expect.any(Date) });
    await runs(websiteId, Array.from({ length: FIRST_PLAN_ATTEMPTS }, () => "consumed"));
    expect(await firstArticleStatus(websiteId)).toMatchObject({ code: "research_gave_up", waiting: false, action: "retry_plan", attempts: { used: FIRST_PLAN_ATTEMPTS, of: FIRST_PLAN_ATTEMPTS } });
  });

  it("tells an article written and deleted from one never written", async () => {
    const site = await free();
    const deleted = () =>
      test.db.insert(spendReservations).values({ key: `articles:${site.websiteId}`, operation: "article.generate", websiteId: site.websiteId, subjectId: randomUUID(), state: "consumed", limitValue: 4 });
    await topic(site.websiteId, 5);
    expect((await firstArticleStatus(site.websiteId))?.deleted).toBeUndefined();
    await deleted();
    const status = await firstArticleStatus(site.websiteId);
    expect(status).toMatchObject({ code: "due_later", deleted: 1 });
    expect(status?.message).toMatch(/^1 article was written and deleted since\. /);
    // All three free articles written and deleted, in the 3-article flow: not "due" any more.
    await deleted();
    await deleted();
    await test.db.insert(creditSettings).values({ key: FREE_FLOW_SWITCH_KEY, value: 1 });
    try {
      expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "articles_used", waiting: false, action: "customer", deleted: 3 });
    } finally {
      await test.db.delete(creditSettings).where(eq(creditSettings.key, FREE_FLOW_SWITCH_KEY));
    }
  });

  it("says when no topic is left, and when a failed article is not tried again by itself", async () => {
    const site = await free();
    await test.db.insert(calendarItems).values({ websiteId: site.websiteId, title: "Removed", status: "skipped" });
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "no_topics", waiting: false, action: "retry_plan" });
    await topic(site.websiteId, 0, { status: "failed", error: "The model declined" });
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "writing_failed", waiting: true });
    await set(site.websiteId, { generationMode: "manual" });
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "writing_failed", waiting: false, action: "customer" });
    await set(site.websiteId, { generationMode: "automatic" });
    await test.db.update(articles).set({ createdAt: new Date(Date.now() - 8 * 86_400_000) }).where(eq(articles.websiteId, site.websiteId));
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "no_topics", waiting: false });
    // Stopped by Free's AI budget: tried again once the limit starts again, however old.
    await test.db.update(articles).set({ error: FREE_PLAN_PAUSED }).where(eq(articles.websiteId, site.websiteId));
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "writing_failed", waiting: true });
  });

  it("says when nobody will start it: an old website, an agency's", async () => {
    const old = await free();
    const before = new Date(Date.now() - FIRST_PLAN_WINDOW_MS - 60_000);
    await set(old.websiteId, { createdAt: before });
    // Free started now: the sweep still looks at it.
    expect(await firstArticleStatus(old.websiteId)).toMatchObject({ code: "research_not_started", waiting: true });
    await test.db.update(freePlanAccounts).set({ startedAt: before }).where(eq(freePlanAccounts.websiteId, old.websiteId));
    expect(await firstArticleStatus(old.websiteId)).toMatchObject({ code: "research_not_started", waiting: false, action: "retry_plan" });
    const agency = await seedWebsite(test, { status: null });
    await test.db.insert(agencyWorkspaces).values({ organizationId: agency.orgId });
    expect(await firstArticleStatus(agency.websiteId)).toMatchObject({ code: "research_not_started", waiting: false });
  });

  it("names Free's pause, manual writing, a failed writing, and the day it is due", async () => {
    const site = await free();
    await topic(site.websiteId);
    expect(await firstArticleStatus(site.websiteId)).toMatchObject({ code: "due_now", waiting: true });
    process.env.FREE_PLAN_DAILY_AI_BUDGET_CENTS = "0";
    try {
      expect(await code(site.websiteId)).toBe("free_paused");
    } finally {
      delete process.env.FREE_PLAN_DAILY_AI_BUDGET_CENTS;
    }
    await set(site.websiteId, { generationMode: "manual" });
    expect(await code(site.websiteId)).toBe("manual");

    const later = await free();
    await topic(later.websiteId, 5);
    expect(await code(later.websiteId)).toBe("due_later");

    const failed = await free();
    await topic(failed.websiteId, 0, { status: "failed", error: "The model declined" });
    const status = await firstArticleStatus(failed.websiteId);
    expect(status?.code).toBe("writing_failed");
    expect(status?.message).toContain("The model declined");
  });
});
