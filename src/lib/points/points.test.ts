import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import { clubComments, clubPosts, clubProfiles, clubReferrals, creditLedger, creditSettings, member, organization, planGrants, plans, platformControls, pointLedger, session, subscriptions, user, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

let current: TestDb;
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => true,
  get db() {
    return current.db;
  },
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

import { deleteComment, setCommentRemoved } from "@/lib/club/comments";
import { deletePost, setPostRemoved } from "@/lib/club/feed";
import { validateClubReferrals } from "@/lib/club/referrals";
import { activeGrant, growWeeksThisMonth, insertGrant, stopGrant, takeEndingGrants } from "@/lib/plans/grants";
import { checkLimit } from "@/lib/usage";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { dailyEarning } from "@/lib/credits/daily";
import { paidWebsiteIds } from "@/lib/club/dofollow";
import { proState } from "@/lib/club/pro";

import { POINTS_CONTROL_KEY } from "./config";
import { recordGesture, recordLinkOpen, recordVisit, settleContribution, settleInvites } from "./earn";
import { pointBalance } from "./ledger";
import { redeemPoints } from "./redeem";
import { remindEndingGrants } from "./reminders";
import { pointsSummary } from "./summary";

const DAY = 24 * 60 * 60 * 1000;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

async function account(options: { confirmed?: boolean; websites?: number; email?: string } = {}) {
  const userId = `u_${randomUUID()}`;
  const orgId = `o_${randomUUID()}`;
  const now = new Date("2026-12-01T00:00:00Z");
  await current.db.insert(user).values({ id: userId, name: "Test", email: options.email ?? `${userId}@test.example`, emailVerified: options.confirmed ?? true, createdAt: now, updatedAt: now });
  await current.db.insert(organization).values({ id: orgId, name: "Test", slug: orgId, createdAt: now });
  await current.db.insert(member).values({ id: randomUUID(), userId, organizationId: orgId, role: "owner", createdAt: now });
  const sites: { id: string; profileId: string; domain: string }[] = [];
  for (let i = 0; i < (options.websites ?? 1); i += 1) {
    const domain = `w${randomUUID().slice(0, 12)}.example`;
    const [site] = await current.db.insert(websites).values({ organizationId: orgId, url: `https://${domain}`, domain, status: "ready" }).returning({ id: websites.id });
    const [profile] = await current.db
      .insert(clubProfiles)
      .values({ websiteId: site.id, organizationId: orgId, handle: `h${randomUUID().slice(0, 12)}`, businessName: domain, websiteUrl: `https://${domain}`, visibility: "visible" })
      .returning({ id: clubProfiles.id });
    sites.push({ id: site.id, profileId: profile.id, domain });
  }
  return { userId, orgId, sites, profileId: sites[0]?.profileId };
}

const setSwitch = (enabled: boolean) =>
  current.db.insert(platformControls).values({ key: POINTS_CONTROL_KEY, enabled }).onConflictDoUpdate({ target: platformControls.key, set: { enabled } });

async function give(userId: string, points: number) {
  await current.db.insert(pointLedger).values({ userId, points, kind: "invite", eventKey: `test:${randomUUID()}`, day: "2026-12-01" });
}

beforeAll(async () => {
  current = await createTestDb();
  await current.db.insert(plans).values({ name: "Grow", tier: "grow", interval: "month", priceCents: 8900, articleLimit: 30, keywordLimit: 400, siteLimit: 1, monthlyCredits: 250, isActive: true, catalogVersion: 9 });
}, 120_000);

beforeEach(async () => {
  await setSwitch(true);
  await current.client.exec("delete from point_ledger; delete from plan_grants; delete from credit_settings where key = 'free_grow_weeks_month';");
});

describe("the daily visit", () => {
  it("gives 1 to 6, then 15 on day 7, then starts again", async () => {
    const { userId } = await account();
    const earned: number[] = [];
    for (let i = 0; i < 9; i += 1) earned.push((await recordVisit(userId, null, { now: new Date(noon("2026-12-01").getTime() + i * DAY) }))!.earned);
    expect(earned).toEqual([1, 2, 3, 4, 5, 6, 15, 1, 2]);
    expect(await pointBalance(userId)).toBe(39);
  });

  it("counts a day once however often the page opens, by the UTC day", async () => {
    const { userId } = await account();
    await Promise.all([1, 2, 3].map(() => recordVisit(userId, null, { now: noon("2026-12-03") })));
    expect((await recordVisit(userId, null, { now: new Date("2026-12-03T23:59:59Z") }))!.earned).toBe(0);
    expect((await recordVisit(userId, null, { now: new Date("2026-12-04T00:00:01Z") }))!.earned).toBe(2);
    expect(await pointBalance(userId)).toBe(3);
  });

  it("starts again at day 1 after a missed day", async () => {
    const { userId } = await account();
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-04"]) await recordVisit(userId, null, { now: noon(day) });
    expect(await pointBalance(userId)).toBe(4);
  });

  it("gives nothing to an unconfirmed address, or while the switch is off", async () => {
    const unconfirmed = await account({ confirmed: false });
    expect(await recordVisit(unconfirmed.userId, null)).toBeNull();
    const { userId } = await account();
    await setSwitch(false);
    expect(await recordVisit(userId, null)).toBeNull();
    expect(await pointsSummary(userId)).toBeNull();
    expect(await pointBalance(unconfirmed.userId)).toBe(0);
  });

  it("is one balance for an account with three websites", async () => {
    const { userId } = await account({ websites: 3 });
    await recordVisit(userId, null, { now: noon("2026-12-01") });
    const summary = (await pointsSummary(userId, noon("2026-12-01")))!;
    expect(summary.balance).toBe(1);
    expect(summary.websites).toHaveLength(3);
  });
});

describe("supporting five businesses", () => {
  const now = noon("2026-12-05");
  async function others(n: number) {
    return Promise.all(Array.from({ length: n }, () => account()));
  }
  const follow = (userId: string, target: string, on = true, at = now) => recordGesture({ userId, kind: "follow", objectId: target, targetProfileId: target, on }, { now: at });

  it("pays 2 at the fifth different business, once", async () => {
    const me = await account();
    const them = await others(6);
    for (const other of them.slice(0, 4)) await follow(me.userId, other.profileId);
    expect(await pointBalance(me.userId)).toBe(0);
    await follow(me.userId, them[4].profileId);
    await follow(me.userId, them[5].profileId);
    expect(await pointBalance(me.userId)).toBe(2);
  });

  it("counts a business once, whatever is done for it", async () => {
    const me = await account();
    const them = await others(4);
    for (const other of them) await follow(me.userId, other.profileId);
    await recordGesture({ userId: me.userId, kind: "profile", objectId: them[0].profileId, targetProfileId: them[0].profileId, on: true }, { now });
    await recordGesture({ userId: me.userId, kind: "post", objectId: randomUUID(), targetProfileId: them[0].profileId, on: true }, { now });
    expect(await pointBalance(me.userId)).toBe(0);
  });

  it("never counts the own businesses", async () => {
    const me = await account({ websites: 6 });
    for (const site of me.sites.slice(1)) await follow(me.userId, site.profileId);
    expect(await pointBalance(me.userId)).toBe(0);
  });

  it("takes the points back with the fifth, and gives them again only once", async () => {
    const me = await account();
    const them = await others(5);
    for (const other of them) await follow(me.userId, other.profileId);
    await follow(me.userId, them[0].profileId, false);
    expect(await pointBalance(me.userId)).toBe(0);
    await follow(me.userId, them[0].profileId, true);
    await follow(me.userId, them[0].profileId, true);
    expect(await pointBalance(me.userId)).toBe(2);
  });

  it("does not count the same five again on another day", async () => {
    const me = await account();
    const them = await others(5);
    for (const other of them) await follow(me.userId, other.profileId);
    const tomorrow = new Date(now.getTime() + DAY);
    for (const other of them) {
      await follow(me.userId, other.profileId, false, tomorrow);
      await follow(me.userId, other.profileId, true, tomorrow);
    }
    expect(await pointBalance(me.userId)).toBe(2);
  });

  it("does not count a follow from before points existed that is taken back and given again", async () => {
    const me = await account();
    for (const other of await others(5)) {
      await follow(me.userId, other.profileId, false);
      await follow(me.userId, other.profileId, true);
    }
    expect(await pointBalance(me.userId)).toBe(0);
  });
});

describe("a post or a comment", () => {
  const day = "2026-12-06";
  const text = "We opened our second workshop this week";
  async function post(me: Awaited<ReturnType<typeof account>>, body: string, at = noon(day)) {
    const [row] = await current.db.insert(clubPosts).values({ profileId: me.profileId, userId: me.userId, body, createdAt: at }).returning({ id: clubPosts.id });
    return row.id;
  }
  const settle = (userId: string, on = day) => settleContribution(userId, on, { now: noon(on) });

  it("pays 3 a day for a real one", async () => {
    const me = await account();
    await post(me, text);
    await post(me, "And another post about something else today");
    await settle(me.userId);
    await settle(me.userId);
    expect(await pointBalance(me.userId)).toBe(3);
  });

  it("pays nothing for a few letters, a link alone, or a text written before", async () => {
    const me = await account();
    await post(me, "ok nice");
    await post(me, "aaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    await post(me, "https://shop.example/a-very-long-address-with-many-words");
    await post(me, text, noon("2026-12-02"));
    await post(me, `${text.toUpperCase()}!!!`);
    await settle(me.userId);
    expect(await pointBalance(me.userId)).toBe(0);
  });

  it("takes the points back when it is deleted the same day, and not later", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const me = await account();
      vi.setSystemTime(noon(day));
      const first = await post(me, text);
      await settle(me.userId);
      expect(await pointBalance(me.userId)).toBe(3);
      await deletePost(me.userId, first);
      await settle(me.userId);
      expect(await pointBalance(me.userId)).toBe(0);
      const second = await post(me, "A second and quite different message for today");
      await settle(me.userId);
      vi.setSystemTime(new Date(noon(day).getTime() + DAY));
      await deletePost(me.userId, second);
      await settle(me.userId);
      expect(await pointBalance(me.userId)).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("takes the points back when an administrator removes it, whenever", async () => {
    const me = await account();
    const other = await account();
    const postId = await post(other, text);
    const [comment] = await current.db.insert(clubComments).values({ postId, profileId: me.profileId, userId: me.userId, body: "That is a lovely workshop, congratulations", createdAt: noon(day) }).returning({ id: clubComments.id });
    await settle(me.userId);
    expect(await pointBalance(me.userId)).toBe(3);
    await setCommentRemoved(comment.id, true, "admin@test.example");
    await settle(me.userId);
    expect(await pointBalance(me.userId)).toBe(0);
    await setCommentRemoved(comment.id, false, "admin@test.example");
    await settle(me.userId);
    expect(await pointBalance(me.userId)).toBe(3);
    await settle(other.userId);
    await setPostRemoved(postId, true, "admin@test.example");
    await settle(other.userId);
    expect(await pointBalance(other.userId)).toBe(0);
    expect(await deleteComment(other.userId, comment.id)).toBe(false);
  });
});

describe("the shared link", () => {
  const now = noon("2026-12-07");
  it("pays 2 a day for another visitor, and a visitor counts once ever", async () => {
    const me = await account();
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "v1" }, { now });
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "v2" }, { now });
    expect(await pointBalance(me.userId)).toBe(2);
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "v1" }, { now: new Date(now.getTime() + DAY) });
    expect(await pointBalance(me.userId)).toBe(2);
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "v3" }, { now: new Date(now.getTime() + DAY) });
    expect(await pointBalance(me.userId)).toBe(4);
  });

  it("never counts the member: signed in, from their own connection, or before they came", async () => {
    const me = await account();
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "mine", viewerUserId: me.userId }, { now });
    await recordVisit(me.userId, "home", { now });
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "home" }, { now });
    expect(await pointBalance(me.userId)).toBe(1);
    await recordLinkOpen({ profileId: me.profileId, visitorKey: "office" }, { now });
    expect(await pointBalance(me.userId)).toBe(3);
    await recordVisit(me.userId, "office", { now });
    expect(await pointBalance(me.userId)).toBe(1);
  });

  it("counts nobody whose address is not known", async () => {
    const me = await account();
    await recordLinkOpen({ profileId: me.profileId, visitorKey: null }, { now });
    expect(await pointBalance(me.userId)).toBe(0);
  });
});

describe("an invited business", () => {
  async function invite(me: Awaited<ReturnType<typeof account>>, friend: Awaited<ReturnType<typeof account>>) {
    await current.db.insert(clubReferrals).values({ referrerProfileId: me.profileId, referredUserId: friend.userId });
    await validateClubReferrals();
    return settleInvites();
  }
  it("pays 30 once", async () => {
    const me = await account();
    await invite(me, await account());
    await settleInvites();
    expect(await pointBalance(me.userId)).toBe(30);
  });

  it("waits for a confirmed address, a website that was read and its visible profile", async () => {
    const me = await account();
    const unconfirmed = await account({ confirmed: false });
    const noWebsite = await account({ websites: 0 });
    const unread = await account();
    await current.db.update(websites).set({ status: "pending" }).where(eq(websites.id, unread.sites[0].id));
    for (const friend of [unconfirmed, noWebsite, unread]) await invite(me, friend);
    expect(await pointBalance(me.userId)).toBe(0);
    await current.db.update(websites).set({ status: "ready" }).where(eq(websites.id, unread.sites[0].id));
    await settleInvites();
    expect(await pointBalance(me.userId)).toBe(30);
  });

  it("pays nothing for the same person, or a website that was already here", async () => {
    const me = await account({ email: "ana.pop@gmail.com" });
    await invite(me, await account({ email: "anapop+2@gmail.com" }));
    const neighbour = await account();
    const now = new Date();
    for (const id of [me.userId, neighbour.userId]) await current.db.insert(session).values({ id: randomUUID(), userId: id, token: randomUUID(), ipAddress: "203.0.113.7", expiresAt: new Date(now.getTime() + DAY), createdAt: now, updatedAt: now });
    await invite(me, neighbour);
    const known = await account();
    const copy = await account();
    await current.db.update(websites).set({ createdAt: noon("2026-12-01") }).where(eq(websites.id, known.sites[0].id));
    await current.db.update(websites).set({ domain: `www.${known.sites[0].domain}`, createdAt: noon("2026-12-02") }).where(eq(websites.id, copy.sites[0].id));
    await invite(me, copy);
    expect(await pointBalance(me.userId)).toBe(0);
  });
});

describe("using the points", () => {
  it("needs the points, and a website of one's own", async () => {
    const me = await account();
    const other = await account();
    await give(me.userId, 249);
    expect(await redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week" })).toEqual({ ok: false, error: "points" });
    await give(me.userId, 1);
    expect(await redeemPoints({ userId: me.userId, websiteId: other.sites[0].id, reward: "week" })).toEqual({ ok: false, error: "not_found" });
    expect(await redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "year" })).toEqual({ ok: false, error: "unknown" });
    await setSwitch(false);
    expect(await redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week" })).toEqual({ ok: false, error: "off" });
    expect(await pointBalance(me.userId)).toBe(250);
  });

  it("spends once when the second press took its time before the first one's period began", async () => {
    const me = await account();
    await give(me.userId, 600);
    const now = new Date();
    const press = (at: Date) => redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week", now: at });
    expect(await press(now)).toMatchObject({ ok: true });
    // Asked 5 ms earlier, but waited for the lock: the period it finds starts "later" than its own time.
    expect(await press(new Date(now.getTime() - 5))).toEqual({ ok: false, error: "running" });
    expect(await pointBalance(me.userId)).toBe(350);
  });

  it("starts Grow for a week at once, pro-rated, and spends once for two clicks", async () => {
    const me = await account();
    await give(me.userId, 600);
    expect(await checkLimit(me.sites[0].id, "articles")).toMatchObject({ allowed: false, reason: "no_active_plan" });
    const results = await Promise.all([1, 2].map(() => redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week" })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: "running" });
    expect(await pointBalance(me.userId)).toBe(350);
    expect(await checkLimit(me.sites[0].id, "articles")).toMatchObject({ allowed: true, limit: 7, monthlyLimit: 30, granted: true });
    expect((await checkLimit(me.sites[0].id, "articles")).free).toBeUndefined();
    const credits = await current.db.select({ amount: creditLedger.amount }).from(creditLedger).where(eq(creditLedger.organizationId, me.orgId));
    expect(credits).toEqual([{ amount: 59 }]);
    expect(await dailyEarning(current.db, me.orgId)).toEqual({ kind: "paid" });
  });

  it("locks again when it ends, keeps the website, and can run again later", async () => {
    const me = await account();
    await give(me.userId, 500);
    const start = new Date(Date.now() - 8 * DAY);
    expect((await redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week", now: start })).ok).toBe(true);
    expect(await activeGrant(me.sites[0].id)).toBeNull();
    expect(await checkLimit(me.sites[0].id, "articles")).toMatchObject({ allowed: false, reason: "no_active_plan" });
    expect((await redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week" })).ok).toBe(true);
  });

  it("is refused on a website that pays or is in its trial, and for a domain that has a plan elsewhere", async () => {
    const [plan] = await current.db.select({ id: plans.id }).from(plans).limit(1);
    const me = await account({ websites: 3 });
    await give(me.userId, 1000);
    await current.db.insert(subscriptions).values([
      { organizationId: me.orgId, websiteId: me.sites[0].id, planId: plan.id, status: "active" },
      { organizationId: me.orgId, websiteId: me.sites[1].id, planId: plan.id, status: "trialing" },
    ]);
    const other = await account();
    await current.db.insert(subscriptions).values({ organizationId: other.orgId, websiteId: other.sites[0].id, planId: plan.id, status: "active" });
    await current.db.update(websites).set({ domain: `www.${other.sites[0].domain}` }).where(eq(websites.id, me.sites[2].id));
    const errors = [];
    for (const site of me.sites) errors.push(await redeemPoints({ userId: me.userId, websiteId: site.id, reward: "week" }));
    expect(errors).toEqual([{ ok: false, error: "paid" }, { ok: false, error: "trial" }, { ok: false, error: "domain" }]);
    expect(await pointBalance(me.userId)).toBe(1000);
  });

  it("stops at the month's total, keeps the points, and opens again next month", async () => {
    await current.db.insert(creditSettings).values({ key: "free_grow_weeks_month", value: 5 });
    const now = noon("2026-12-10");
    const [a, b, c] = await Promise.all([account(), account(), account()]);
    for (const me of [a, b, c]) await give(me.userId, 800);
    expect((await redeemPoints({ userId: a.userId, websiteId: a.sites[0].id, reward: "month", now })).ok).toBe(true);
    expect(await redeemPoints({ userId: b.userId, websiteId: b.sites[0].id, reward: "month", now })).toEqual({ ok: false, error: "month" });
    expect((await redeemPoints({ userId: b.userId, websiteId: b.sites[0].id, reward: "week", now })).ok).toBe(true);
    expect(await redeemPoints({ userId: c.userId, websiteId: c.sites[0].id, reward: "week", now })).toEqual({ ok: false, error: "month" });
    expect(await pointBalance(c.userId)).toBe(800);
    expect((await pointsSummary(c.userId, now))!.month).toEqual({ open: { week: false, month: false }, nextOpens: "2027-01-01T00:00:00.000Z" });
    expect(await growWeeksThisMonth(current.db, now)).toEqual({ points: 5, admin: 0 });
    expect((await redeemPoints({ userId: c.userId, websiteId: c.sites[0].id, reward: "week", now: noon("2027-01-02") })).ok).toBe(true);
  });

  it("is never paid for the Network", async () => {
    const me = await account();
    await give(me.userId, 250);
    await redeemPoints({ userId: me.userId, websiteId: me.sites[0].id, reward: "week" });
    expect((await paidWebsiteIds([me.sites[0].id])).size).toBe(0);
    expect(await proState(me.profileId)).toMatchObject({ pro: false, business: false });
  });
});

describe("a gift and its end", () => {
  it("gives Grow for the days chosen, stops at once, and is reminded about once", async () => {
    const me = await account();
    const now = noon("2026-12-10");
    const grant = await current.db.transaction((tx) => insertGrant(tx, { websiteId: me.sites[0].id, days: 14, source: "admin", grantedBy: "admin@test.example", now }));
    expect(await takeEndingGrants(current.db, now)).toEqual([]);
    const near = new Date(grant.endsAt.getTime() - DAY);
    expect(await remindEndingGrants(near)).toBe(1);
    expect(await remindEndingGrants(near)).toBe(0);
    expect(await isFreePlanWebsite(me.sites[0].id)).toBe(false);
    expect(await stopGrant(current.db, grant.id, "admin@test.example", near)).toMatchObject({ websiteId: me.sites[0].id });
    expect(await activeGrant(me.sites[0].id, current.db, near)).toBeNull();
    expect(await stopGrant(current.db, grant.id, "admin@test.example", near)).toBeNull();
    const [row] = await current.db.select().from(planGrants).where(eq(planGrants.id, grant.id));
    expect(row.pointsSpent).toBe(0);
  });
});

describe("the ledger", () => {
  it("refuses a changed row", async () => {
    const me = await account();
    await give(me.userId, 5);
    await expect(current.db.execute(sql`update point_ledger set points = 500 where user_id = ${me.userId}`)).rejects.toThrow();
    expect(await pointBalance(me.userId)).toBe(5);
  });
});
