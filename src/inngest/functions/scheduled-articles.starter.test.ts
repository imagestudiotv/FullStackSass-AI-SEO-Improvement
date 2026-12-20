import { randomUUID } from "node:crypto";

import { asc, eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { billingCheckouts, calendarItems, plans, subscriptions, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Starter's pace (client, 2026-12-19, "Publish twice a week on your blog"): 8
 * articles a month, 3 or 4 days apart, right across the free trial and the
 * renewals, and never a ninth. The real scheduler, queueing and allowance
 * ledger on PGlite, as scheduled-articles.daily-cap.test.ts.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: async () => ({ format: "guide", minItems: null, basis: "keyword", results: 0 }),
}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: vi.fn(async () => ({ ids: ["evt"] })),
    createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
  },
}));
vi.mock("@/lib/articles/generate", () => ({ generateOutline: vi.fn(), generateBody: vi.fn(), sanitizeHtml: (html: string) => html, countWords: () => 0 }));
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => false, generateArticleImage: vi.fn() }));
vi.mock("@/lib/plugin/sync", () => ({ nudgePluginIfDue: vi.fn() }));
vi.mock("@/lib/publishing/controls", () => ({ isControlEnabled: vi.fn(async () => true) }));

import { scheduleDates } from "@/lib/keywords/calendar";
import { planSchedule } from "@/lib/keywords/replan";
import { isStarterWebsite } from "@/lib/usage";

import { scheduledArticles } from "./scheduled-articles";

type Job = { handler: (ctx: unknown) => Promise<unknown> };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const step = { run: async (_id: string, fn: () => unknown) => fn() };
const DAY = 86_400_000;
const addDays = (day: string, count: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + count * DAY).toISOString().slice(0, 10);

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  await test.client.exec("delete from articles; delete from calendar_items; delete from spend_reservations; delete from notifications; delete from billing_checkouts; delete from subscriptions; delete from websites; delete from plans; delete from job_outbox");
});
afterEach(() => vi.useRealTimers());

async function row(tier: string, articleLimit: number, catalogVersion = 2) {
  const [plan] = await test.db
    .insert(plans)
    .values({ name: tier, tier, priceCents: 100, articleLimit, keywordLimit: 100, siteLimit: 1, monthlyCredits: 100, catalogVersion })
    .returning({ id: plans.id });
  return plan!.id;
}

/** A website whose free trial of `planId` starts on `day`. */
async function trial(planId: string, day: string) {
  vi.setSystemTime(new Date(`${day}T10:00:00Z`));
  const { websiteId, orgId } = await seedWebsite(test, { status: null });
  await test.db.update(websites).set({ generationMode: "automatic", autoPublish: true }).where(eq(websites.id, websiteId));
  await test.db.insert(subscriptions).values({
    organizationId: orgId, websiteId, planId, status: "trialing", provider: "stripe", stripeSubscriptionId: `sub_${randomUUID()}`,
    currentPeriodStart: new Date(`${day}T10:00:00Z`), currentPeriodEnd: new Date(`${addDays(day, 3)}T10:00:00Z`),
  });
  await test.db.insert(billingCheckouts).values({ organizationId: orgId, websiteId, provider: "stripe", planId, status: "completed", trialDays: 3 });
  return websiteId;
}
const period = (websiteId: string, status: string, start: string, end: string) =>
  test.db
    .update(subscriptions)
    .set({ status, currentPeriodStart: new Date(`${start}T10:00:00Z`), currentPeriodEnd: new Date(`${end}T10:00:00Z`) })
    .where(eq(subscriptions.websiteId, websiteId));
/** `count` topics, one a day from `from`. */
const topics = (websiteId: string, from: string, count: number) =>
  test.db.insert(calendarItems).values(Array.from({ length: count }, (_, i) => ({ websiteId, title: `Topic ${i + 1}`, status: "planned", scheduledFor: new Date(`${addDays(from, i)}T09:00:00Z`) })));

/** Two runs a day from `from`, everything queued written; returns the days an article was started on. */
async function live(websiteId: string, from: string, count: number, each?: (day: string) => Promise<unknown>) {
  const started: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const day = addDays(from, i);
    await each?.(day);
    for (const hour of ["11:00", "14:00"]) {
      vi.setSystemTime(new Date(`${day}T${hour}:00Z`));
      await (scheduledArticles as unknown as Job).handler({ step, logger });
      // PGlite stamps rows with the real clock: the scheduler's time is given to what it started.
      const { rows } = await test.client.query("update articles set status = 'draft', body_html = '<p>x</p>', created_at = $2, updated_at = $2 where website_id = $1 and status = 'queued' returning id", [websiteId, `${day}T${hour}:00Z`]);
      await test.client.query("update calendar_items ci set status = 'generated' from articles a where a.calendar_item_id = ci.id and a.website_id = $1", [websiteId]);
      started.push(...rows.map(() => day));
    }
  }
  return started;
}
const gaps = (days: string[]) => days.slice(1).map((day, i) => (new Date(day).getTime() - new Date(days[i]!).getTime()) / DAY);

describe("Starter's articles", () => {
  it("one in the trial, then 8 in each paid month, 3 or 4 days apart", async () => {
    const websiteId = await trial(await row("starter", 8), "2027-01-01");
    await topics(websiteId, "2027-01-01", 40);
    const started = await live(websiteId, "2027-01-01", 66, async (day) => {
      if (day === "2027-01-04") await period(websiteId, "active", "2027-01-04", "2027-02-04");
      if (day === "2027-02-04") await period(websiteId, "active", "2027-02-04", "2027-03-04");
    });
    expect(started.filter((day) => day < "2027-01-04")).toEqual(["2027-01-01"]);
    // A 31-day month, then one of 28 days.
    expect(started.filter((day) => day >= "2027-01-04" && day < "2027-02-04")).toHaveLength(8);
    expect(started.filter((day) => day >= "2027-02-04" && day < "2027-03-04")).toHaveLength(8);
    expect(Math.min(...gaps(started))).toBeGreaterThanOrEqual(3);
    expect(Math.max(...gaps(started))).toBeLessThanOrEqual(5);
    expect(new Set(started).size).toBe(started.length);
  }, 120_000);

  it("makes up days without writing three days apart, never two at once and never a ninth", async () => {
    const websiteId = await trial(await row("starter", 8), "2027-01-01");
    await topics(websiteId, "2027-01-01", 30);
    await period(websiteId, "active", "2027-01-04", "2027-02-04");
    // Writing was off for the first 12 days.
    const started = await live(websiteId, "2027-01-16", 19);
    expect(started).toHaveLength(7);
    expect(Math.min(...gaps(started))).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it("plans its calendar four days apart, as it writes", async () => {
    const websiteId = await trial(await row("starter", 8), "2027-01-01");
    expect(await planSchedule(websiteId, new Date("2027-01-01T11:00:00Z"))).toMatchObject({ everyDays: 4, notBefore: new Date("2027-01-01T00:00:00Z") });
    await topics(websiteId, "2027-01-01", 3);
    await live(websiteId, "2027-01-01", 1);
    const waiting = await test.db.select({ at: calendarItems.scheduledFor }).from(calendarItems).where(eq(calendarItems.status, "planned")).orderBy(asc(calendarItems.scheduledFor));
    const spaced = waiting.map((item) => item.at!.toISOString().slice(0, 10));
    // Written one, its next two: on the days they will be written.
    expect(spaced).toEqual(["2027-01-05", "2027-01-09"]);
    const layout = await planSchedule(websiteId, new Date("2027-01-01T14:00:00Z"));
    expect(scheduleDates(3, new Date("2027-01-01T14:00:00Z"), { ...layout, occupied: [new Date("2027-01-01T09:00:00Z")] }).map((date) => date.toISOString().slice(0, 10))).toEqual(["2027-01-05", "2027-01-09", "2027-01-13"]);
  });

  it("goes to one a day, its topics brought forward, once the website moves up to Grow", async () => {
    const websiteId = await trial(await row("starter", 8), "2027-01-01");
    for (const [i, day] of ["2027-01-01", "2027-01-05", "2027-01-09", "2027-01-13", "2027-01-17"].entries()) {
      await test.db.insert(calendarItems).values({ websiteId, title: `Topic ${i}`, status: "planned", scheduledFor: new Date(`${day}T09:00:00Z`) });
    }
    expect(await live(websiteId, "2027-01-01", 1)).toEqual(["2027-01-01"]);
    expect(await isStarterWebsite(websiteId)).toBe(true);
    await test.db.update(subscriptions).set({ planId: await row("grow", 30), status: "active" }).where(eq(subscriptions.websiteId, websiteId));
    expect(await isStarterWebsite(websiteId)).toBe(false);
    expect(await live(websiteId, "2027-01-02", 4)).toEqual(["2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05"]);
  });

  it("is not the Starter withdrawn earlier, nor any other plan: those keep one a day", async () => {
    const websiteId = await trial(await row("starter", 8, 1), "2027-01-01");
    await period(websiteId, "active", "2027-01-01", "2027-02-01");
    await topics(websiteId, "2027-01-01", 12);
    expect(await isStarterWebsite(websiteId)).toBe(false);
    expect(await live(websiteId, "2027-01-01", 4)).toEqual(["2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"]);
  });
});
