import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import {
  clubActivityDays,
  clubMemberships,
  clubNotifications,
  clubProfiles,
  clubPromotions,
  clubPurchases,
  clubReferrals,
  clubRewardClaims,
  clubRewardGrants,
  clubRpEvents,
  websites,
} from "@/lib/db/schema";
import * as dbSchema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The engagement wave on a disposable database replayed from the real
 * migrations (0110 included): reputation awards (idempotent, capped per
 * day, never for self-votes or members without a profile), level-up
 * notifications, streak milestones claimed once, the validated-referral
 * rule end to end, ownership verification with DNS and fetch mocked,
 * comments' helpful endorsements, polls, saves and challenges, and the
 * reward grants applied once through the monetisation code (wallet, reward
 * Pro membership, boost promotion).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { setChallenge, challengeProgress } from "./challenges";
import { addComment, reportComment, toggleCommentUpvote } from "./comments";
import { onPostPublished, onPostRemoved, onPostUpvoteToggled, syncProfileMilestones } from "./engage-hooks";
import { createPost, togglePostUpvote } from "./feed";
import { businessesYouMightLike } from "./businesses";
import { createPollPost, pollsFor, votePoll } from "./polls";
import { proState } from "./pro";
import { grantProfileBoost, grantProTrialDays } from "./pro-grants";
import { cardColumns, ensureClubProfileForWebsite } from "./profiles";
import { promoBalance } from "./promo-credits";
import { recordClubReferral, validateClubReferrals } from "./referrals";
import { awardRp, rpTotal } from "./reputation";
import { applyPendingRewardGrants, applyRewardGrant, recordRewardGrant } from "./reward-grants";
import { recordActivity } from "./rewards";
import { listSavedPosts, toggleSave } from "./saves";
import { checkBadges } from "./badge";
import { checkBadgeNow, ensureVerification, verifiedProfiles, verifyProfileDomain, type OwnershipDeps } from "./verification";

let test: TestDb;
const DAY = 24 * 60 * 60 * 1000;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
});

async function account(verified = true) {
  const id = `u_${tag()}`;
  await test.db.insert(user).values({ id, name: "Owner", email: `${id}@mail.test`, emailVerified: verified });
  return id;
}

/** A workspace with an owner, a website and its Network profile. */
async function member_(options: { verified?: boolean; ownerId?: string } = {}) {
  const ownerId = options.ownerId ?? (await account(options.verified ?? true));
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  return { ownerId, orgId, websiteId: site.id, domain, profileId: profile!.id };
}

async function events(profileId: string) {
  return test.db.select().from(clubRpEvents).where(eq(clubRpEvents.profileId, profileId));
}

describe("reputation awards", () => {
  it("are idempotent by their event key", async () => {
    const a = await member_();
    const first = await awardRp({ profileId: a.profileId, reason: "first_post", eventKey: "first_post" });
    const again = await awardRp({ profileId: a.profileId, reason: "first_post", eventKey: "first_post" });
    expect(first).toMatchObject({ awarded: true, total: 20 });
    expect(again).toEqual({ awarded: false, reason: "duplicate" });
    expect(await rpTotal(a.profileId)).toBe(20);
  });

  it("reward at most 5 genuine upvotes a day, and more the next UTC day", async () => {
    const author = await member_();
    const post = await createPost({ userId: author.ownerId, profileId: author.profileId, body: "Hello #Growth" });
    if (!post.ok) throw new Error("post");
    const day1 = new Date("2026-12-04T23:00:00Z");
    const voters = [];
    for (let n = 0; n < 7; n += 1) voters.push(await member_());
    const results = [];
    for (const voter of voters.slice(0, 6)) {
      await togglePostUpvote(voter.ownerId, post.id);
      results.push(await onPostUpvoteToggled({ voterUserId: voter.ownerId, postId: post.id, on: true, now: day1 }));
    }
    expect(results.filter((r) => r === "rewarded")).toHaveLength(5);
    expect(results.filter((r) => r === "capped")).toHaveLength(1);
    expect(await rpTotal(author.profileId)).toBe(25);
    // 00:30 UTC the next day: a new day, a new cap.
    await togglePostUpvote(voters[6].ownerId, post.id);
    expect(await onPostUpvoteToggled({ voterUserId: voters[6].ownerId, postId: post.id, on: true, now: new Date("2026-12-05T00:30:00Z") })).toBe("rewarded");
    expect(await rpTotal(author.profileId)).toBe(30);
    // Each upvote also made the author's day count for the streak, and notified them (once per voter).
    const activity = await test.db.select().from(clubActivityDays).where(and(eq(clubActivityDays.profileId, author.profileId), eq(clubActivityDays.task, "upvote")));
    expect(new Set(activity.map((row) => String(row.day)))).toEqual(new Set(["2026-12-04", "2026-12-05"]));
    const notes = await test.db.select().from(clubNotifications).where(and(eq(clubNotifications.profileId, author.profileId), eq(clubNotifications.kind, "post_upvote")));
    expect(notes).toHaveLength(7);
  });

  it("never reward a self-vote, nor a voter without a Network profile", async () => {
    const author = await member_();
    const post = await createPost({ userId: author.ownerId, profileId: author.profileId, body: "Mine" });
    if (!post.ok) throw new Error("post");
    expect(await onPostUpvoteToggled({ voterUserId: author.ownerId, postId: post.id, on: true })).toBe("ignored");
    const lurker = await account();
    expect(await onPostUpvoteToggled({ voterUserId: lurker, postId: post.id, on: true })).toBe("ignored");
    expect(await rpTotal(author.profileId)).toBe(0);
  });

  it("take an upvote back when it is withdrawn, and never count it twice when it is given again", async () => {
    const author = await member_();
    const voter = await member_();
    const post = await createPost({ userId: author.ownerId, profileId: author.profileId, body: "Toggle me" });
    if (!post.ok) throw new Error("post");
    await onPostUpvoteToggled({ voterUserId: voter.ownerId, postId: post.id, on: true });
    await onPostUpvoteToggled({ voterUserId: voter.ownerId, postId: post.id, on: true });
    expect(await rpTotal(author.profileId)).toBe(5);
    expect(await onPostUpvoteToggled({ voterUserId: voter.ownerId, postId: post.id, on: false })).toBe("revoked");
    expect(await rpTotal(author.profileId)).toBe(0);
    await onPostUpvoteToggled({ voterUserId: voter.ownerId, postId: post.id, on: true });
    expect(await rpTotal(author.profileId)).toBe(5);
    // An administrator removes the post: its upvote reputation goes.
    expect(await onPostRemoved(post.id)).toBe(1);
    expect(await rpTotal(author.profileId)).toBe(0);
  });

  it("notify a level-up once", async () => {
    const a = await member_();
    for (let n = 0; n < 5; n += 1) await awardRp({ profileId: a.profileId, reason: "referral", eventKey: `referral:test-${n}` });
    const notes = await test.db.select().from(clubNotifications).where(and(eq(clubNotifications.profileId, a.profileId), eq(clubNotifications.kind, "level_up")));
    expect(notes).toHaveLength(1);
    expect(notes[0].data).toEqual({ level: 1 });
  });

  it("give the one-time profile awards when the profile qualifies", async () => {
    const a = await member_();
    await syncProfileMilestones(a.profileId);
    expect(await rpTotal(a.profileId)).toBe(0);
    await test.db
      .update(clubProfiles)
      .set({ businessName: "Shoe Shop", description: "Handmade shoes", about: "We make handmade shoes in Milan since 1970.", category: "Retail", country: "Italy" })
      .where(eq(clubProfiles.id, a.profileId));
    await syncProfileMilestones(a.profileId);
    await syncProfileMilestones(a.profileId);
    expect((await events(a.profileId)).map((e) => e.reason)).toEqual(["profile_complete"]);
    await onPostPublished({ profileId: a.profileId, postId: randomUUID() });
    expect(await rpTotal(a.profileId)).toBe(70);
  });
});

describe("the former Network Rewards (the points took their place, 20 Dec 2026)", () => {
  it("still record an active day once, and give nothing for a week of them", async () => {
    const a = await member_();
    const now = new Date();
    for (let n = 0; n < 7; n += 1) await recordActivity(a.profileId, "contribution", `post:seed-${n}`, new Date(now.getTime() - n * DAY));
    await recordActivity(a.profileId, "contribution", "post:seed-0", now);
    expect(await test.db.select().from(clubActivityDays).where(eq(clubActivityDays.profileId, a.profileId))).toHaveLength(7);
    expect(await test.db.select().from(clubRewardClaims).where(eq(clubRewardClaims.profileId, a.profileId))).toHaveLength(0);
    expect(await promoBalance(a.profileId)).toBe(0);
  });

  it("have no way left to claim one", async () => {
    const actions = await import("./engage-actions");
    const rewards = await import("./rewards");
    expect([...Object.keys(actions), ...Object.keys(rewards)].filter((name) => /claim/i.test(name))).toEqual([]);
  });
});

describe("referrals", () => {
  it("validate only a verified account with a website, outside the referrer's workspace, rewarding once", async () => {
    const referrer = await member_();
    const cookie = `${referrer.profileId}.${Math.floor(Date.now() / 1000) - 60}`;
    // Signs up from the link, email not verified yet, no website yet.
    const newcomer = await account(false);
    expect(await recordClubReferral({ referredUserId: newcomer, cookie, userCreatedAt: new Date() })).toBe(true);
    expect(await recordClubReferral({ referredUserId: newcomer, cookie, userCreatedAt: new Date() })).toBe(false);
    expect((await validateClubReferrals()).validated).toBe(0);
    // Verifies the email: still no website.
    await test.db.update(user).set({ emailVerified: true }).where(eq(user.id, newcomer));
    expect((await validateClubReferrals({ referredUserId: newcomer })).validated).toBe(0);
    // Adds a website: validated.
    await member_({ ownerId: newcomer });
    const [first, second] = await Promise.all([validateClubReferrals({ referredUserId: newcomer }), validateClubReferrals({ referredUserId: newcomer })]);
    expect(first.validated + second.validated).toBe(1);
    expect(await rpTotal(referrer.profileId)).toBe(100);
    const grants = await test.db.select().from(clubRewardGrants).where(eq(clubRewardGrants.profileId, referrer.profileId));
    expect(grants).toEqual([expect.objectContaining({ kind: "promo_credits", amount: 5 })]);
    expect(grants[0].appliedAt).not.toBeNull();
    expect(await promoBalance(referrer.profileId)).toBe(5);
    const [row] = await test.db.select().from(clubReferrals).where(eq(clubReferrals.referredUserId, newcomer));
    expect(row.validatedAt).not.toBeNull();
  });

  it("never count someone from the referrer's own workspace, nor an account older than the link", async () => {
    const referrer = await member_();
    const colleague = await account(true);
    await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: referrer.orgId, userId: colleague, role: "member", createdAt: new Date() });
    await recordClubReferral({ referredUserId: colleague, cookie: `${referrer.profileId}.${Math.floor(Date.now() / 1000)}` });
    expect((await validateClubReferrals({ referredUserId: colleague })).rejected).toBe(1);
    expect(await rpTotal(referrer.profileId)).toBe(0);
    const old = await account(true);
    expect(await recordClubReferral({ referredUserId: old, cookie: `${referrer.profileId}.${Math.floor(Date.now() / 1000)}`, userCreatedAt: new Date(Date.now() - DAY) })).toBe(false);
  });
});

describe("domain verification", () => {
  const deps = (records: string[][], pages: Record<string, string> = {}): OwnershipDeps => ({
    resolveTxt: async (domain) => (domain.startsWith("www.") ? [] : records),
    fetchText: async (url) => pages[url] ?? null,
  });

  it("checks the profile's token on the server and awards +100 once", async () => {
    const a = await member_();
    const v = await ensureVerification(a.profileId);
    expect(v).toMatchObject({ domain: a.domain, verified: false });
    expect(v.token).toMatch(/^repget-verify-[0-9a-f]{24}$/);
    expect((await ensureVerification(a.profileId)).token).toBe(v.token);
    const t0 = new Date("2026-12-04T10:00:00Z");
    const wrong = await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "dns", now: t0, deps: deps([["repget-verify-someone-else"]]) });
    expect(wrong).toMatchObject({ ok: true, verified: false });
    expect(await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "dns", now: new Date(t0.getTime() + 5000), deps: deps([[v.token!]]) })).toEqual({ ok: false, error: "cooldown" });
    const right = await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "dns", now: new Date(t0.getTime() + 60_000), deps: deps([["v=spf1"], [v.token!]]) });
    expect(right).toMatchObject({ ok: true, verified: true });
    expect((await verifiedProfiles([a.profileId])).has(a.profileId)).toBe(true);
    await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "dns", now: new Date(t0.getTime() + 120_000), deps: deps([[v.token!]]) });
    expect(await rpTotal(a.profileId)).toBe(100);
  });

  it("accepts the meta tag or the file, and refuses someone else's profile", async () => {
    const a = await member_();
    const v = await ensureVerification(a.profileId);
    const meta = deps([], { [`https://${a.domain}/`]: `<html><head><meta name="repget-verification" content="${v.token}"></head></html>` });
    expect(await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "meta", deps: meta })).toMatchObject({ ok: true, verified: true });
    const b = await member_();
    const vb = await ensureVerification(b.profileId);
    const file = deps([], { [`https://www.${b.domain}/repget-verify.txt`]: `${vb.token}\n` });
    expect(await verifyProfileDomain({ userId: b.ownerId, profileId: b.profileId, method: "file", deps: file })).toMatchObject({ ok: true, verified: true });
    expect(await verifyProfileDomain({ userId: a.ownerId, profileId: b.profileId, method: "file", deps: file })).toEqual({ ok: false, error: "no_profile" });
  });

  it("is a new proof when the website moves to another domain", async () => {
    const a = await member_();
    const v = await ensureVerification(a.profileId);
    await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "dns", deps: deps([[v.token!]]) });
    await test.db.update(clubProfiles).set({ websiteUrl: "https://moved-elsewhere.com/" }).where(eq(clubProfiles.id, a.profileId));
    expect((await verifiedProfiles([a.profileId])).has(a.profileId)).toBe(false);
    const moved = await ensureVerification(a.profileId);
    expect(moved).toMatchObject({ domain: "moved-elsewhere.com", verified: false });
    expect(moved.token).not.toBe(v.token);
  });
});

describe("comments", () => {
  it("are written as a profile, endorsed as helpful by others (+10, 3 a day), never by their author", async () => {
    const author = await member_();
    const commenter = await member_();
    const post = await createPost({ userId: author.ownerId, profileId: author.profileId, body: "Ask me" });
    if (!post.ok) throw new Error("post");
    const comments = [];
    for (let n = 0; n < 4; n += 1) {
      const result = await addComment({ userId: commenter.ownerId, profileId: commenter.profileId, postId: post.id, body: `Useful answer ${n}` });
      if (!result.ok) throw new Error(result.error);
      comments.push(result.id);
    }
    const reply = await addComment({ userId: author.ownerId, profileId: author.profileId, postId: post.id, parentId: comments[0], body: "Thanks" });
    expect(reply.ok).toBe(true);
    expect(await toggleCommentUpvote(commenter.ownerId, comments[0])).toEqual({ ok: false, error: "own" });
    const endorser = await member_();
    for (const id of comments) expect(await toggleCommentUpvote(endorser.ownerId, id)).toMatchObject({ ok: true, on: true, count: 1 });
    expect(await rpTotal(commenter.profileId)).toBe(30);
    expect(await reportComment(endorser.ownerId, comments[1])).toBe("reported");
    expect(await reportComment(endorser.ownerId, comments[1])).toBe("already");
    const notes = await test.db.select().from(clubNotifications).where(eq(clubNotifications.profileId, author.profileId));
    expect(notes.filter((n) => n.kind === "comment")).toHaveLength(4);
    const toCommenter = await test.db.select().from(clubNotifications).where(and(eq(clubNotifications.profileId, commenter.profileId), eq(clubNotifications.kind, "reply")));
    expect(toCommenter).toHaveLength(1);
    expect(await addComment({ userId: author.ownerId, profileId: commenter.profileId, postId: post.id, body: "Not mine" })).toEqual({ ok: false, error: "no_profile" });
  });
});

describe("polls, saves and challenges", () => {
  it("take one vote per profile, the author's own included (Daniel, 2026-12-08)", async () => {
    const author = await member_();
    const voter = await member_();
    expect(await createPollPost({ userId: author.ownerId, profileId: author.profileId, question: "Best day?", options: ["Monday"] })).toEqual({ ok: false, error: "options" });
    const poll = await createPollPost({ userId: author.ownerId, profileId: author.profileId, question: "Best day?", options: ["Monday", "Friday", "friday"] });
    if (!poll.ok) throw new Error("poll");
    const vote = await votePoll({ userId: voter.ownerId, profileId: voter.profileId, postId: poll.id, option: 1 });
    expect(vote).toMatchObject({ ok: true, poll: { options: ["Monday", "Friday"], counts: [0, 1], total: 1, mine: 1 } });
    expect(await votePoll({ userId: voter.ownerId, profileId: voter.profileId, postId: poll.id, option: 0 })).toMatchObject({ ok: false, error: "already" });
    expect(await votePoll({ userId: voter.ownerId, profileId: voter.profileId, postId: poll.id, option: 7 })).toMatchObject({ ok: false, error: "option" });
    expect((await pollsFor([poll.id], [author.profileId])).get(poll.id)).toMatchObject({ author: true, mine: null, total: 1 });
    // The author votes in their own poll, once, and still sees who voted for what.
    expect(await votePoll({ userId: author.ownerId, profileId: author.profileId, postId: poll.id, option: 0 })).toMatchObject({ ok: true, poll: { counts: [1, 1], total: 2, mine: 0, author: true } });
    expect(await votePoll({ userId: author.ownerId, profileId: author.profileId, postId: poll.id, option: 1 })).toMatchObject({ ok: false, error: "already" });
    expect((await pollsFor([poll.id], [author.profileId])).get(poll.id)?.voters).toHaveLength(2);
  });

  it("save posts privately and track challenges per profile", async () => {
    const a = await member_();
    const post = await createPost({ userId: a.ownerId, profileId: a.profileId, body: "Keep me" });
    if (!post.ok) throw new Error("post");
    const reader = await account();
    expect(await toggleSave(reader, "post", post.id)).toEqual({ ok: true, on: true });
    expect((await listSavedPosts(reader)).map((p) => p.id)).toEqual([post.id]);
    expect(await toggleSave(reader, "post", post.id)).toEqual({ ok: true, on: false });
    expect(await setChallenge({ userId: a.ownerId, profileId: a.profileId, challengeId: "seven-day-sprint", complete: true })).toEqual({ ok: false, error: "not_joined" });
    expect(await setChallenge({ userId: a.ownerId, profileId: a.profileId, challengeId: "seven-day-sprint", complete: false })).toEqual({ ok: true, status: "joined" });
    expect(await setChallenge({ userId: a.ownerId, profileId: a.profileId, challengeId: "seven-day-sprint", complete: true })).toEqual({ ok: true, status: "complete" });
    expect(Object.fromEntries(await challengeProgress(a.profileId))).toEqual({ "seven-day-sprint": "complete" });
    expect(await rpTotal(a.profileId)).toBe(0);
  });
});

describe("reward grants", () => {
  it("give 7 days of Network Pro once, as a reward membership that never renews", async () => {
    const a = await member_();
    const key = `club-milestone:${a.profileId}:referral-5`;
    const before = Date.now();
    const [one, two] = await Promise.all([
      grantProTrialDays({ organizationId: a.orgId, profileId: a.profileId, days: 7, idempotencyKey: key }),
      grantProTrialDays({ organizationId: a.orgId, profileId: a.profileId, days: 7, idempotencyKey: key }),
    ]);
    expect([one, two].filter(Boolean)).toHaveLength(1);
    expect(await grantProTrialDays({ organizationId: a.orgId, profileId: a.profileId, days: 7, idempotencyKey: key })).toBe(false);
    const memberships = await test.db.select().from(clubMemberships).where(eq(clubMemberships.profileId, a.profileId));
    expect(memberships).toHaveLength(1);
    expect(memberships[0]).toMatchObject({ product: "pro", provider: "reward", status: "active", cancelAtPeriodEnd: true });
    const days = (memberships[0].currentPeriodEnd!.getTime() - before) / DAY;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
    const state = await proState(a.profileId);
    expect(state).toMatchObject({ pro: true, source: "membership" });
    // Pro's benefits, not the Business mark (Daniel, 16 Dec 2026): not on its card, not in the businesses carousel.
    expect(state.business).toBe(false);
    const label = async () => (await test.db.select({ pro: cardColumns.pro }).from(clubProfiles).where(eq(clubProfiles.id, a.profileId)))[0].pro;
    const carousel = async () => (await businessesYouMightLike({ actingId: null }, { limit: 500 })).map((row) => row.id);
    expect(await label()).toBe(false);
    expect(await carousel()).not.toContain(a.profileId);
    // The same profile paying for Pro is a Business.
    await test.db.update(clubMemberships).set({ provider: "stripe" }).where(eq(clubMemberships.profileId, a.profileId));
    expect((await proState(a.profileId)).business).toBe(true);
    expect(await label()).toBe(true);
    expect(await carousel()).toContain(a.profileId);
    await test.db.update(clubMemberships).set({ provider: "reward" }).where(eq(clubMemberships.profileId, a.profileId));
    const purchases = await test.db.select().from(clubPurchases).where(eq(clubPurchases.profileId, a.profileId));
    expect(purchases).toEqual([expect.objectContaining({ provider: "reward", status: "paid", amountCents: 0, product: "pro_month" })]);
    const [grant] = await test.db.select().from(clubRewardGrants).where(eq(clubRewardGrants.idempotencyKey, key));
    expect(grant).toMatchObject({ kind: "pro_trial_days", amount: 7, profileId: a.profileId });
    expect(grant.appliedAt).not.toBeNull();
    expect(await applyRewardGrant(grant.id)).toEqual({ applied: false, reason: "already" });
  });

  it("give a 24-hour boost once, as a sponsored promotion", async () => {
    const a = await member_();
    const key = `club-milestone:${a.profileId}:streak-30`;
    expect(await grantProfileBoost({ profileId: a.profileId, hours: 24, idempotencyKey: key })).toBe(true);
    expect(await grantProfileBoost({ profileId: a.profileId, hours: 24, idempotencyKey: key })).toBe(false);
    const promotions = await test.db.select().from(clubPromotions).where(eq(clubPromotions.profileId, a.profileId));
    expect(promotions).toHaveLength(1);
    expect(promotions[0]).toMatchObject({ kind: "quick_boost", label: "sponsored" });
    expect(promotions[0].endsAt.getTime() - promotions[0].startsAt.getTime()).toBe(DAY);
  });

  it("left unapplied are applied by the daily retry, once", async () => {
    const a = await member_();
    const key = `retry:${tag()}`;
    // Recorded for the workspace only (its wallet is its first visible profile), not applied yet.
    const recorded = await recordRewardGrant({ kind: "promo_credits", organizationId: a.orgId, amount: 3, reason: "network_test", idempotencyKey: key });
    expect(recorded.created).toBe(true);
    expect(await promoBalance(a.profileId)).toBe(0);
    const [first, second] = await Promise.all([applyPendingRewardGrants(), applyPendingRewardGrants()]);
    expect(first + second).toBeGreaterThanOrEqual(1);
    expect(await applyPendingRewardGrants()).toBe(0);
    expect(await promoBalance(a.profileId)).toBe(3);
    const [grant] = await test.db.select().from(clubRewardGrants).where(eq(clubRewardGrants.idempotencyKey, key));
    expect(grant).toMatchObject({ profileId: a.profileId });
    expect(grant.appliedAt).not.toBeNull();
  });

  it("stay unapplied while there is no profile to receive them", async () => {
    const recorded = await recordRewardGrant({ kind: "promo_credits", organizationId: `org_${tag()}`, amount: 2, reason: "network_test", idempotencyKey: `none:${tag()}` });
    expect(await applyRewardGrant(recorded.id!)).toEqual({ applied: false, reason: "no_profile" });
    const [grant] = await test.db.select().from(clubRewardGrants).where(eq(clubRewardGrants.id, recorded.id!));
    expect(grant.appliedAt).toBeNull();
  });
});

describe("badge and ownership saves (production driver)", () => {
  // postgres-js (production) cannot send a Date bound inside a raw sql`` fragment
  // ("Received an instance of Date"); PGlite accepts it, so the bound values are checked here.
  function recordingDb() {
    const params: unknown[] = [];
    const db = drizzle(test.client, { schema: dbSchema, logger: { logQuery: (_query, values) => params.push(...values) } });
    return { db, dates: () => params.filter((value) => value instanceof Date) };
  }
  const badgePage = async () => '<a\n  href="https://www.repget.com/@someone"\n  rel="nofollow">Find us on RepGet</a>';

  it("the badge check saves a found badge without binding a Date", async () => {
    const a = await member_();
    const { db, dates } = recordingDb();
    const now = new Date("2026-12-21T09:12:08.482Z");
    expect(await checkBadgeNow({ userId: a.ownerId, profileId: a.profileId, now, fetchPage: badgePage }, db)).toEqual({ ok: true, found: true });
    expect(dates()).toEqual([]);
    const [row] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, a.profileId));
    expect(row).toMatchObject({ badgeOk: true, badgeOkSince: now, badgeCheckedAt: now, dofollowSource: "badge" });
  });

  it("the weekly badge check saves found badges without binding a Date", async () => {
    await member_();
    const { db, dates } = recordingDb();
    const result = await checkBadges({ limit: 5, fetchPage: badgePage }, db);
    expect(result.checked).toBeGreaterThan(0);
    expect(result.ok).toBe(result.checked);
    expect(dates()).toEqual([]);
  });

  it("a passed ownership check saves without binding a Date", async () => {
    const a = await member_();
    const v = await ensureVerification(a.profileId);
    const { db, dates } = recordingDb();
    const now = new Date("2026-12-21T10:00:00Z");
    const deps: OwnershipDeps = { resolveTxt: async () => [[v.token!]], fetchText: async () => null };
    expect(await verifyProfileDomain({ userId: a.ownerId, profileId: a.profileId, method: "dns", now, deps }, db)).toMatchObject({ ok: true, verified: true });
    expect(dates()).toEqual([]);
    expect((await ensureVerification(a.profileId)).verifiedAt).toEqual(now);
  });
});
