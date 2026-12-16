import { randomUUID } from "node:crypto";

import { and, eq, sql } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, user } from "@/lib/db/auth-tables";
import { articles, calendarItems, clusters, creditSettings, freePlanAccounts, freePlanEvents, keywords, lifecycleEmails, notifications, platformControls, publishLogs, sitePosts, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The Free 3-article flow on real Postgres (PGlite), switch on (Daniel, 12
 * Dec 2026): the hold, Write by hand, and the reminders with their dedupe.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const sent = vi.hoisted(() => ({
  sendEmail: vi.fn<(options: { to: string; subject: string; text: string; html: string }) => Promise<{ ok: true; id: string }>>(async () => ({
    ok: true as const,
    id: `msg_${Math.random().toString(36).slice(2)}`,
  })),
}));
vi.mock("@/lib/email/send", () => sent);
const queue = vi.hoisted(() => ({
  queueArticleForCalendarItem: vi.fn(async () => ({ ok: true as const, articleId: "new" })),
  requeueArticle: vi.fn(async () => ({ ok: true as const, articleId: "again" })),
}));
vi.mock("@/inngest/functions/generate-article", () => queue);
const editor = vi.hoisted(() => ({ siteId: "" }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async () => ({ ok: true, context: { site: { id: editor.siteId } } })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/client", () => ({
  inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));
// The live check's fetching is tested on fixtures (lib/indexing): here it finds nothing.
const live = vi.hoisted(() => ({ checkSites: vi.fn(async () => ({ found: 0, requests: 0, checked: 0, sites: [] })) }));
vi.mock("@/lib/indexing/live-check", async (importOriginal) => ({ ...(await importOriginal<object>()), checkSites: live.checkSites }));
// The one planning call of the plan extension (free-flow-plan.ts): titles made up here, no model.
const planner = vi.hoisted(() => ({
  planCalendar: vi.fn(async (groups: { name: string; terms: string[] }[], limit: number, _intents: unknown, schedule: { occupied?: Date[] }) => {
    const last = Math.max(...(schedule.occupied ?? [new Date()]).map((day) => day.getTime()));
    return Array.from({ length: limit }, (_, i) => ({
      title: `New angle ${i + 1}`,
      targetKeyword: groups[0].terms[i % groups[0].terms.length],
      intent: null,
      clusterName: groups[0].name,
      scheduledFor: new Date(last + (i + 1) * 86_400_000),
    }));
  }),
}));
vi.mock("@/lib/keywords/calendar", async (importOriginal) => ({ ...(await importOriginal<object>()), planCalendar: planner.planCalendar }));
// The topic check on the safer article rules: answered here, no model.
const fit = vi.hoisted(() => ({ checkFit: vi.fn() }));
vi.mock("@/lib/keywords/topic-fit", async (importOriginal) => ({ ...(await importOriginal<object>()), checkFit: fit.checkFit }));

import { generateFromCalendarItem } from "@/lib/articles/actions";
import { GUARD_CHOSEN_KEY, GUARD_SITE_PREFIX } from "@/lib/articles/article-guard";
import { reviewHashSql } from "@/lib/articles/review";
import { LIFECYCLE_CONTROL_KEY } from "@/lib/email/lifecycle";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { FREE_FLOW_SWITCH_KEY, utcDay } from "./free-flow";
import { readFreeFlow } from "./free-flow-server";
import { extendFlowPlan } from "./free-flow-plan";
import { runFreeFlowSite } from "./free-flow-run";
import { freeFlowMessage, freePlanMessage, FREE_PLAN_PUBLISH_FIRST } from "./free-plan";
import { freePublishHold } from "./free-publish-hold";

process.env.BETTER_AUTH_SECRET = "test-secret-for-unsubscribe-links";

const DAY = 86_400_000;
/** Midday UTC today: a run an hour or three later is still the same UTC day. */
const noon = () => new Date(utcDay(new Date()).getTime() + 12 * 3_600_000);
let test: TestDb;

/** On since long ago, unless a test says when: the reminders never count from before the switch (remindFrom). */
async function setSwitch(on: boolean, since: Date = new Date(Date.now() - 60 * DAY)) {
  await test.db
    .insert(creditSettings)
    .values({ key: FREE_FLOW_SWITCH_KEY, value: on ? 1 : 0, updatedAt: since })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value: on ? 1 : 0, updatedAt: since } });
}

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  sent.sendEmail.mockClear();
  queue.queueArticleForCalendarItem.mockClear();
  live.checkSites.mockClear();
  planner.planCalendar.mockClear();
  await test.db
    .insert(platformControls)
    .values({ key: LIFECYCLE_CONTROL_KEY, enabled: true })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled: true } });
  await setSwitch(true);
});

async function freeSite() {
  const site = await seedWebsite(test, { status: null });
  const userId = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@example.test`, emailVerified: true });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: site.orgId, userId, role: "owner", createdAt: new Date() });
  await test.db.insert(freePlanAccounts).values({ organizationId: site.orgId, websiteId: site.websiteId, userId, domain: `${site.orgId}.example` });
  return { ...site, userId };
}

async function article(websiteId: string, createdAt: Date, liveAt: Date | null = null) {
  const [row] = await test.db
    .insert(articles)
    .values({
      websiteId,
      title: `Article ${randomUUID().slice(0, 6)}`,
      bodyHtml: "<p>Written.</p>",
      status: "ready",
      publishedUrl: liveAt ? `https://example.test/${randomUUID()}` : null,
      firstLiveAt: liveAt,
      createdAt,
      updatedAt: createdAt,
    })
    .returning({ id: articles.id });
  return row.id;
}

async function topics(websiteId: string, count: number, from: Date) {
  for (let i = 0; i < count; i += 1) {
    await test.db.insert(calendarItems).values({ websiteId, title: `Topic ${i + 1}`, scheduledFor: new Date(from.getTime() + (i + 1) * DAY) });
  }
}

const runSite = (site: { websiteId: string; orgId: string }) => ({ websiteId: site.websiteId, organizationId: site.orgId, url: "https://example.test", domain: "example.test", sitemapUrl: null });

/** A day later, seen from a fixed clock: everything that happened moves one day back. */
async function dayPasses() {
  await test.client.exec(`
    update articles set created_at = created_at - interval '1 day', first_live_at = first_live_at - interval '1 day', review_approved_at = review_approved_at - interval '1 day';
    update lifecycle_emails set created_at = created_at - interval '1 day', updated_at = updated_at - interval '1 day';
    update notifications set created_at = created_at - interval '1 day';
    update credit_settings set updated_at = updated_at - interval '1 day';
  `);
}
const bellsOf = (orgId: string, type: "free_flow.article_waiting" | "free_flow.unlock_next") =>
  test.db.select().from(notifications).where(and(eq(notifications.organizationId, orgId), eq(notifications.type, type)));
const emailsOf = (orgId: string) => test.db.select().from(lifecycleEmails).where(eq(lifecycleEmails.scope, `org:${orgId}`));

describe("the hold, switch on", () => {
  it("lets the first article come, then holds on one waiting article", async () => {
    const site = await freeSite();
    expect(await freePublishHold(site.websiteId)).toEqual({ held: false });
    const first = await article(site.websiteId, new Date(Date.now() - 2 * DAY));
    expect(await freePublishHold(site.websiteId)).toMatchObject({ held: true, flow: "waiting", newestArticleId: first });
  });

  it("holds until the day after the last one went live, then opens", async () => {
    const today = await freeSite();
    await article(today.websiteId, new Date(Date.now() - 2 * DAY), new Date());
    expect(await freePublishHold(today.websiteId)).toMatchObject({ held: true, flow: "tomorrow" });

    const yesterday = await freeSite();
    await article(yesterday.websiteId, new Date(Date.now() - 3 * DAY), new Date(Date.now() - 2 * DAY));
    expect(await freePublishHold(yesterday.websiteId)).toEqual({ held: false });
  });

  it("dates an article RepGet published by its publish log, not by a later edit", async () => {
    const site = await freeSite();
    const id = await article(site.websiteId, new Date(Date.now() - 3 * DAY));
    await test.db.insert(publishLogs).values({ articleId: id, status: "published", createdAt: new Date(Date.now() - 2 * DAY) });
    // Published by RepGet (no first_live_at), then edited today.
    await test.db.update(articles).set({ status: "published", updatedAt: new Date() }).where(eq(articles.id, id));
    expect(await freePublishHold(site.websiteId)).toEqual({ held: false });
    expect((await readFreeFlow(site.websiteId))?.articles[0].liveAt?.getTime()).toBeLessThan(Date.now() - DAY);

    // No publish log either: live before today, not held.
    const bare = await freeSite();
    const other = await article(bare.websiteId, new Date(Date.now() - 3 * DAY));
    await test.db.update(articles).set({ status: "published", updatedAt: new Date() }).where(eq(articles.id, other));
    expect(await freePublishHold(bare.websiteId)).toEqual({ held: false });
  });

  it("stops at three, even with every one live", async () => {
    const site = await freeSite();
    for (let i = 3; i > 0; i -= 1) await article(site.websiteId, new Date(Date.now() - (i + 5) * DAY), new Date(Date.now() - (i + 4) * DAY));
    expect(await freePublishHold(site.websiteId)).toMatchObject({ held: true, flow: "used_up" });
  });

  it("keeps the old two-waiting rule while the switch is off, and never holds a paying website", async () => {
    await setSwitch(false);
    const site = await freeSite();
    await article(site.websiteId, new Date(Date.now() - DAY));
    expect(await freePublishHold(site.websiteId)).toEqual({ held: false });
    await setSwitch(true);
    const paid = await seedWebsite(test);
    await article(paid.websiteId, new Date(Date.now() - DAY));
    expect(await freePublishHold(paid.websiteId)).toEqual({ held: false });
    expect(await readFreeFlow(paid.websiteId)).toBeNull();
  });

  it("refuses Write by hand with the flow's own message, and starts nothing", async () => {
    const site = await freeSite();
    editor.siteId = site.websiteId;
    await article(site.websiteId, new Date(Date.now() - DAY));
    const result = await generateFromCalendarItem(site.websiteId, randomUUID());
    expect(result).toEqual({ ok: false, error: freeFlowMessage("waiting") });
    expect(result.ok === false && result.error).not.toBe(FREE_PLAN_PUBLISH_FIRST);
    expect(queue.queueArticleForCalendarItem).not.toHaveBeenCalled();
  });
});

describe("runFreeFlowSite: the reminders", () => {
  it("sends each waiting step once: bell and email, deduplicated", async () => {
    const site = await freeSite();
    const now = noon();
    // The second article (the first's day 0 belongs to first_article_ready), written a day ago.
    await article(site.websiteId, new Date(now.getTime() - 10 * DAY), new Date(now.getTime() - 9 * DAY));
    const waiting = await article(site.websiteId, new Date(now.getTime() - DAY - 60_000));

    const first = await runFreeFlowSite(runSite(site), now);
    expect(first).toMatchObject({ emails: 1, bells: 1, checked: 1 });
    expect(live.checkSites).toHaveBeenCalledTimes(1);
    expect(sent.sendEmail).toHaveBeenCalledTimes(1);
    // Through sign-in, back to the article page, where its link is pasted.
    expect(sent.sendEmail.mock.calls[0][0].text).toContain(encodeURIComponent(`/websites/${site.websiteId}/articles/${waiting}`));

    const again = await runFreeFlowSite(runSite(site), new Date(now.getTime() + 3 * 3_600_000));
    expect(again).toMatchObject({ emails: 0, bells: 0 });
    const bells = await test.db.select().from(notifications).where(and(eq(notifications.organizationId, site.orgId), eq(notifications.type, "free_flow.article_waiting")));
    expect(bells).toHaveLength(1);
    expect(bells[0].href).toBe(`/websites/${site.websiteId}/articles/${waiting}?reminder=1`);
  });

  it("skips the email of the first article's day 0, but rings the bell", async () => {
    const site = await freeSite();
    const now = noon();
    await article(site.websiteId, new Date(now.getTime() - 60_000));
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ emails: 0, bells: 1 });
  });

  it("after the third article: tomorrow's locked topic, once a day on the bell and by the email schedule", async () => {
    const site = await freeSite();
    const now = noon();
    for (let i = 3; i > 0; i -= 1) await article(site.websiteId, new Date(now.getTime() - (i + 8) * DAY), new Date(now.getTime() - (i + 6) * DAY));
    await topics(site.websiteId, 5, now);

    const first = await runFreeFlowSite(runSite(site), now);
    expect(first).toMatchObject({ bells: 1, emails: 1 });
    const mail = sent.sendEmail.mock.calls[0][0];
    // Used up seven days ago, five locked topics: one further each day, so today it is the third.
    expect(mail.text).toContain("Topic 3");
    expect(mail.text).toContain(`/billing?site=${site.websiteId}#plan`);

    expect(await runFreeFlowSite(runSite(site), new Date(now.getTime() + 3_600_000))).toMatchObject({ bells: 0, emails: 0 });
  });

  it("sends at most one email a day and tells about one article, for a website with two waiting at the switch-on", async () => {
    const site = await freeSite();
    const now = noon();
    await setSwitch(true, new Date(now.getTime() - 60_000));
    const oldest = await article(site.websiteId, new Date(now.getTime() - 40 * DAY));
    const newer = await article(site.websiteId, new Date(now.getTime() - 33 * DAY));

    const perDay: number[] = [];
    for (let day = 0; day <= 8; day++) {
      const before = sent.sendEmail.mock.calls.length;
      // Three runs the same day.
      for (const hours of [0, 3, 6]) await runFreeFlowSite(runSite(site), new Date(now.getTime() + hours * 3_600_000));
      perDay.push(sent.sendEmail.mock.calls.length - before);
      await dayPasses();
    }
    // Days 1, 3 and 7 (day 0 of the very first article is the "first article is ready" email's).
    expect(perDay).toEqual([0, 1, 0, 1, 0, 0, 0, 1, 0]);
    for (const [mail] of sent.sendEmail.mock.calls) {
      expect(mail.text).toContain(encodeURIComponent(`/articles/${oldest}`));
      expect(mail.text).not.toContain(newer);
    }
    // One line in the bell, brought up to date, not one per reminder.
    expect(await bellsOf(site.orgId, "free_flow.article_waiting")).toHaveLength(1);
  });

  it("starts the next article's reminders when the one before it went live", async () => {
    const site = await freeSite();
    const now = noon();
    await article(site.websiteId, new Date(now.getTime() - 40 * DAY), now);
    const second = await article(site.websiteId, new Date(now.getTime() - 33 * DAY));
    expect(await runFreeFlowSite(runSite(site), new Date(now.getTime() + 3_600_000))).toMatchObject({ emails: 1, bells: 1 });
    const [bell] = await bellsOf(site.orgId, "free_flow.article_waiting");
    expect(bell.href).toBe(`/websites/${site.websiteId}/articles/${second}?reminder=0`);
  });

  it("sends 'ready to publish' before 'unlock' when both are due, and the other one the day after", async () => {
    const site = await freeSite();
    const now = noon();
    for (const days of [30, 25]) await article(site.websiteId, new Date(now.getTime() - days * DAY), new Date(now.getTime() - (days - 1) * DAY));
    // The last free one, ready for nine days without a run: its last reminder and the first unlock email are both due.
    await article(site.websiteId, new Date(now.getTime() - 9 * DAY));
    await topics(site.websiteId, 5, now);

    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ emails: 1 });
    expect(await runFreeFlowSite(runSite(site), new Date(now.getTime() + 3_600_000))).toMatchObject({ emails: 0 });
    expect((await emailsOf(site.orgId)).map((row) => row.kind)).toEqual(["free_flow_ready"]);
    // The last free article: a plan continues, no "next free article".
    expect(sent.sendEmail.mock.calls[0][0].text).toContain(DEC16_FREE_FLOW.en.email.next);
    const [bell] = await bellsOf(site.orgId, "free_flow.article_waiting");
    expect(bell.body).toBe(DEC16_FREE_FLOW.en.bellWaitingLast);

    await dayPasses();
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ emails: 1 });
    expect((await emailsOf(site.orgId)).map((row) => row.kind).sort()).toEqual(["free_flow_ready", "free_flow_unlock"]);
  });

  it("keeps one unread unlock bell, with another topic each day; a read one is left alone", async () => {
    const site = await freeSite();
    const now = noon();
    for (let i = 3; i > 0; i -= 1) await article(site.websiteId, new Date(now.getTime() - (i + 1) * DAY), new Date(now.getTime() - i * DAY));
    await topics(site.websiteId, 3, now);

    const titles: string[] = [];
    for (let day = 0; day < 4; day++) {
      expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ bells: 1 });
      const bells = await bellsOf(site.orgId, "free_flow.unlock_next");
      expect(bells).toHaveLength(1);
      titles.push(/Topic \d/.exec(bells[0].title)![0]);
      await dayPasses();
    }
    expect(titles).toEqual(["Topic 2", "Topic 3", "Topic 1", "Topic 2"]);

    await test.db.update(notifications).set({ readAt: now }).where(eq(notifications.organizationId, site.orgId));
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ bells: 1 });
    expect(await bellsOf(site.orgId, "free_flow.unlock_next")).toHaveLength(2);
  });

  it("stops the unlock bell and email after 84 days", async () => {
    const site = await freeSite();
    const now = noon();
    await setSwitch(true, new Date(now.getTime() - 200 * DAY));
    for (let i = 3; i > 0; i -= 1) await article(site.websiteId, new Date(now.getTime() - (i + 90) * DAY), new Date(now.getTime() - (i + 85) * DAY));
    await topics(site.websiteId, 3, now);
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ emails: 0, bells: 0 });
  });

  it("does nothing while the switch is off", async () => {
    await setSwitch(false);
    const site = await freeSite();
    await article(site.websiteId, new Date(Date.now() - DAY - 60_000));
    expect(await runFreeFlowSite(runSite(site))).toMatchObject({ emails: 0, bells: 0, checked: 0 });
    expect(live.checkSites).not.toHaveBeenCalled();
  });
});

describe("with the RepGet team's review on", () => {
  afterEach(async () => {
    await test.db.delete(platformControls).where(sql`${platformControls.key} in ('managed_review', 'two_step_articles')`);
  });

  it.each([
    ["the review alone", ["managed_review"]],
    ["the two-step flow", ["managed_review", "two_step_articles"]],
  ])("%s: a pending article is the team's, and its reminders count from the approval", async (_name, keys) => {
    for (const key of keys) await test.db.insert(platformControls).values({ key, enabled: true });
    const site = await freeSite();
    const now = noon();
    // Written six days ago and not approved yet: nothing for the customer to publish, so not a word.
    const id = await article(site.websiteId, new Date(now.getTime() - 6 * DAY));
    await test.db.update(articles).set({ reviewStatus: "pending" }).where(eq(articles.id, id));
    expect((await readFreeFlow(site.websiteId, now))?.state).toMatchObject({ kind: "waiting", written: 1, article: null, inProgress: 1 });
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ emails: 0, bells: 0, checked: 0 });

    // Approved an hour ago: that is day 0, not day 6.
    const approvedAt = new Date(now.getTime() - 3_600_000);
    await test.db
      .update(articles)
      .set({ reviewStatus: "approved", reviewApprovedAt: approvedAt, reviewApprovedHash: sql`${reviewHashSql}` })
      .where(eq(articles.id, id));
    const snapshot = await readFreeFlow(site.websiteId, now);
    expect(snapshot?.state).toMatchObject({ kind: "waiting", article: { id } });
    expect(snapshot?.articles[0].readySince).toEqual(approvedAt);
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ bells: 1, checked: 1 });
    const [bell] = await bellsOf(site.orgId, "free_flow.article_waiting");
    expect(bell.href).toContain("?reminder=0");
  });
});

describe("a start refused by the month's allowance", () => {
  it("says the flow's words on Free while it is on, and the month's while it is off", async () => {
    const site = await freeSite();
    editor.siteId = site.websiteId;
    const refused = { ok: false as const, error: freePlanMessage("articlesUsed") };
    queue.queueArticleForCalendarItem.mockResolvedValueOnce(refused as never);
    expect(await generateFromCalendarItem(site.websiteId, randomUUID())).toEqual({ ok: false, error: freeFlowMessage("used_up") });
    await setSwitch(false);
    queue.queueArticleForCalendarItem.mockResolvedValueOnce(refused as never);
    expect(await generateFromCalendarItem(site.websiteId, randomUUID())).toEqual(refused);
  });
});

describe("extendFlowPlan: a website planned before the switch", () => {
  async function plannedBefore() {
    const site = await freeSite();
    const [cluster] = await test.db.insert(clusters).values({ websiteId: site.websiteId, name: "Whitening", pillarKeyword: "teeth whitening" }).returning({ id: clusters.id });
    await test.db.insert(keywords).values(["teeth whitening", "whitening cost", "home whitening"].map((term) => ({ websiteId: site.websiteId, term, clusterId: cluster.id })));
    const now = noon();
    // Free's four topics a week apart, from next week.
    await test.db.insert(calendarItems).values([7, 14, 21, 28].map((d, i) => ({ websiteId: site.websiteId, title: `Topic ${i + 1}`, status: "planned", scheduledFor: new Date(now.getTime() + d * DAY) })));
    return { site, now };
  }

  it("moves the topics to one a day and adds the rest of the thirty in one planning call, once", async () => {
    const { site, now } = await plannedBefore();
    expect(await extendFlowPlan({ websiteId: site.websiteId, organizationId: site.orgId }, now)).toEqual({ status: "extended", redated: 4, added: 26 });
    expect(planner.planCalendar).toHaveBeenCalledTimes(1);
    expect(planner.planCalendar.mock.calls[0][1]).toBe(26);
    expect(planner.planCalendar.mock.calls[0][3]).toMatchObject({ repeatKeywords: true, everyDays: 1 });

    const items = await test.db.select().from(calendarItems).where(eq(calendarItems.websiteId, site.websiteId));
    expect(items).toHaveLength(30);
    const old = items.filter((item) => item.title.startsWith("Topic ")).sort((a, b) => a.scheduledFor!.getTime() - b.scheduledFor!.getTime());
    const days = old.map((item) => item.scheduledFor!.toISOString().slice(0, 10));
    expect(old.map((item) => item.title)).toEqual(["Topic 1", "Topic 2", "Topic 3", "Topic 4"]);
    expect(new Set(days).size).toBe(4);
    expect(old[3].scheduledFor!.getTime() - old[0].scheduledFor!.getTime()).toBeLessThanOrEqual(3 * DAY);
    expect(old[0].scheduledFor!.getTime()).toBeLessThan(now.getTime() + 2 * DAY);

    // Once per website: never planned again, not every three hours.
    expect(await extendFlowPlan({ websiteId: site.websiteId, organizationId: site.orgId }, now)).toEqual({ status: "skipped", reason: "planned" });
    await test.db.delete(calendarItems).where(eq(calendarItems.websiteId, site.websiteId));
    expect(await extendFlowPlan({ websiteId: site.websiteId, organizationId: site.orgId }, now)).toEqual({ status: "skipped", reason: "already_tried" });
    expect(planner.planCalendar).toHaveBeenCalledTimes(1);
  });

  it("puts what the business sells among the first three, after the topics the customer already sees", async () => {
    const extend = async (kept: number) => {
      const { site, now } = await plannedBefore();
      await test.db.update(websites).set({ industry: "Dental clinic", services: ["Dental implants"], language: "English" }).where(eq(websites.id, site.websiteId));
      const [cluster] = await test.db.insert(clusters).values({ websiteId: site.websiteId, name: "Implants", pillarKeyword: "dental implants cost" }).returning({ id: clusters.id });
      await test.db.insert(keywords).values({ websiteId: site.websiteId, term: "dental implants cost", clusterId: cluster.id, priorityScore: 1 });
      await test.db.update(keywords).set({ priorityScore: 50 }).where(eq(keywords.term, "teeth whitening"));
      const items = await test.db.select({ id: calendarItems.id }).from(calendarItems).where(eq(calendarItems.websiteId, site.websiteId));
      for (const item of items.slice(kept)) await test.db.delete(calendarItems).where(eq(calendarItems.id, item.id));
      planner.planCalendar.mockClear();
      await extendFlowPlan({ websiteId: site.websiteId, organizationId: site.orgId }, now);
      return (planner.planCalendar.mock.calls[0][0] as { name: string }[]).map((topic) => topic.name);
    };
    expect((await extend(1))[0]).toBe("Implants");
    // Four planned already: the first three are the customer's plan, and the rest is dealt as before.
    expect((await extend(4))[0]).toBe("Whitening");
  });

  describe("on the safer article rules", () => {
    async function guardedSite() {
      const planned = await plannedBefore();
      const { websiteId } = planned.site;
      await test.db.update(websites).set({ industry: "Dental clinic", services: ["Teeth whitening"], language: "English" }).where(eq(websites.id, websiteId));
      await test.db.insert(platformControls).values([{ key: GUARD_CHOSEN_KEY, enabled: true }, { key: `${GUARD_SITE_PREFIX}${websiteId}`, enabled: true }]).onConflictDoNothing();
      fit.checkFit.mockReset();
      return { ...planned, extend: () => extendFlowPlan({ websiteId, organizationId: planned.site.orgId }, planned.now) };
    }
    const answered = (misfits: string[]) => async (_scope: unknown, items: { term: string }[]) => ({
      rejected: [], passed: [], professional: [], sentToModel: items.length, modelSkipped: null, usage: { inputTokens: 100, outputTokens: 20 },
      decisions: items.map(({ term }) => ({ term, decision: misfits.includes(term) ? "rejected" : "fits", by: "ai", reason: null })),
    });

    it("plans only what fits and the website's own articles do not cover, after one check", async () => {
      const { site, extend } = await guardedSite();
      await test.db.insert(sitePosts).values({ websiteId: site.websiteId, postType: "posts", remoteId: 1, title: "Whitening Cost", url: "https://shop.example/1" });
      fit.checkFit.mockImplementation(answered(["home whitening"]));
      expect(await extend()).toEqual({ status: "extended", redated: 4, added: 26 });
      expect(fit.checkFit).toHaveBeenCalledTimes(1);
      const [groups, , , schedule] = planner.planCalendar.mock.calls[0];
      expect(groups).toEqual([{ name: "Whitening", pillarKeyword: "teeth whitening", terms: ["teeth whitening"] }]);
      expect(schedule).toMatchObject({ guarded: true });
    });

    it("plans nothing new when nothing fits, and does not ask again", async () => {
      const { extend } = await guardedSite();
      fit.checkFit.mockImplementation(answered(["teeth whitening", "whitening cost", "home whitening"]));
      expect(await extend()).toEqual({ status: "skipped", reason: "no_fit" });
      expect(await extend()).toEqual({ status: "skipped", reason: "already_tried" });
      expect(planner.planCalendar).not.toHaveBeenCalled();
    });

    it("leaves the plan as it is and tries again later when the check did not answer and cost nothing", async () => {
      const { site, extend } = await guardedSite();
      const dates = async () => (await test.db.select({ at: calendarItems.scheduledFor }).from(calendarItems).where(eq(calendarItems.websiteId, site.websiteId))).map((row) => row.at?.getTime()).sort();
      const before = await dates();
      fit.checkFit.mockImplementation(async (_scope: unknown, items: { term: string }[]) => ({
        rejected: [], passed: [], professional: [], sentToModel: 0, modelSkipped: "Overloaded", usage: { inputTokens: 0, outputTokens: 0 },
        decisions: items.map(({ term }) => ({ term, decision: "unchecked", by: "none", reason: null })),
      }));
      expect(await extend()).toEqual({ status: "skipped", reason: "not_checked" });
      expect(await dates()).toEqual(before);
      expect(await test.db.select().from(freePlanEvents).where(eq(freePlanEvents.source, site.websiteId))).toEqual([]);
    });
  });

  it("does nothing while the switch is off", async () => {
    const { site, now } = await plannedBefore();
    await setSwitch(false);
    expect(await extendFlowPlan({ websiteId: site.websiteId, organizationId: site.orgId }, now)).toEqual({ status: "skipped", reason: "not_in_flow" });
    expect(planner.planCalendar).not.toHaveBeenCalled();
  });

  it("runs from the flow's cron", async () => {
    const { site, now } = await plannedBefore();
    await article(site.websiteId, new Date(now.getTime() - 3 * DAY), new Date(now.getTime() - 2 * DAY));
    expect(await runFreeFlowSite(runSite(site), now)).toMatchObject({ planned: 26 });
  });
});
