import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, user } from "@/lib/db/auth-tables";
import { articles, calendarItems, creditSettings, freePlanAccounts, notifications, platformControls } from "@/lib/db/schema";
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

import { generateFromCalendarItem } from "@/lib/articles/actions";
import { LIFECYCLE_CONTROL_KEY } from "@/lib/email/lifecycle";
import { FREE_FLOW_SWITCH_KEY, utcDay } from "./free-flow";
import { readFreeFlow } from "./free-flow-server";
import { runFreeFlowSite } from "./free-flow-run";
import { freeFlowMessage, FREE_PLAN_PUBLISH_FIRST } from "./free-plan";
import { freePublishHold } from "./free-publish-hold";

process.env.BETTER_AUTH_SECRET = "test-secret-for-unsubscribe-links";

const DAY = 86_400_000;
/** Midday UTC today: a run an hour or three later is still the same UTC day. */
const noon = () => new Date(utcDay(new Date()).getTime() + 12 * 3_600_000);
let test: TestDb;

async function setSwitch(on: boolean) {
  await test.db
    .insert(creditSettings)
    .values({ key: FREE_FLOW_SWITCH_KEY, value: on ? 1 : 0 })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value: on ? 1 : 0 } });
}

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  sent.sendEmail.mockClear();
  queue.queueArticleForCalendarItem.mockClear();
  live.checkSites.mockClear();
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
    expect(mail.text).toContain("Topic 1");
    expect(mail.text).toContain(`/billing?site=${site.websiteId}#plan`);

    expect(await runFreeFlowSite(runSite(site), new Date(now.getTime() + 3_600_000))).toMatchObject({ bells: 0, emails: 0 });
  });

  it("does nothing while the switch is off", async () => {
    await setSwitch(false);
    const site = await freeSite();
    await article(site.websiteId, new Date(Date.now() - DAY - 60_000));
    expect(await runFreeFlowSite(runSite(site))).toMatchObject({ emails: 0, bells: 0, checked: 0 });
    expect(live.checkSites).not.toHaveBeenCalled();
  });
});
