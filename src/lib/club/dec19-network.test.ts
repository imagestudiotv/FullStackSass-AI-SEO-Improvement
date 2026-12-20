import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { blogProfiles, clubActivityDays, clubFollows, clubNotifications, clubPosts, clubPostUpvotes, clubProfiles, clubRpEvents, clubTeamGestures, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * 19 December 2026 ticket, "Repget Network", on the migrations' own database
 * (0131): RepGet's three profiles follow every member profile and upvote
 * every post by themselves, each once ever, one a day, and none of it counts
 * as something a person gave; a member's own other profiles can be followed
 * from every list.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { businessesYouMightLike } from "./businesses";
import { profileStats } from "./engage-data";
import { onPostUpvoteToggled } from "./engage-hooks";
import { createPost, deletePost, listFeed, togglePostUpvote } from "./feed";
import { businessesToMeet } from "./meet";
import { listConnections } from "./profile-data";
import { ensureClubProfileForWebsite, listDirectory } from "./profiles";
import { loadSideBoxes } from "./rankings";
import { teamFollowRound, teamPostUpvoteRound } from "./team-gestures";
import { topDiscussions } from "./trending";
import { toggleFollow } from "./upvotes";
import { viewerMarks, type ClubViewer } from "./viewer";
import { TEAM_FOLLOW, TEAM_POST_UPVOTE } from "./config";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Noon, so that "two hours later" is the same UTC day. */
const NOW = new Date("2026-12-20T12:00:00Z");
const after = (ms: number) => new Date(NOW.getTime() + ms);

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.db.delete(clubPosts);
  await test.db.delete(clubProfiles);
  await test.db.delete(blogProfiles);
});

async function person() {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Person", email: `${userId}@mail.test`, emailVerified: true });
  return userId;
}

/** A member's profile, created at `at`; `userId`: a login that has others already. */
async function business(at: Date, owner?: string) {
  const userId = owner ?? (await person());
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const profile = (await ensureClubProfileForWebsite(site.id, "sync"))!;
  await test.db.update(clubProfiles).set({ createdAt: at }).where(eq(clubProfiles.id, profile.id));
  return { userId, id: profile.id };
}

/** The three team profiles, run by one account. */
async function team(count = 3) {
  const userId = await person();
  const ids: string[] = [];
  for (let n = 0; n < count; n += 1) {
    const [blog] = await test.db.insert(blogProfiles).values({ ownerUserId: userId, name: `Team ${n}`, slug: `team${n}-${tag()}`, sortOrder: n }).returning({ id: blogProfiles.id });
    const [row] = await test.db
      .insert(clubProfiles)
      .values({ blogProfileId: blog.id, handle: `team-${tag()}`, businessName: `Team ${n}`, createdVia: "team", createdAt: new Date("2026-11-01T00:00:00Z") })
      .returning({ id: clubProfiles.id });
    ids.push(row.id);
  }
  return { userId, ids };
}

async function publish(author: { userId: string; id: string }, at: Date, body = "Hello") {
  const post = await createPost({ userId: author.userId, profileId: author.id, body });
  if (!post.ok) throw new Error(post.error);
  await test.db.update(clubPosts).set({ createdAt: at }).where(eq(clubPosts.id, post.id));
  return post.id;
}

const followersOf = async (id: string) => (await test.db.select().from(clubFollows).where(eq(clubFollows.followedProfileId, id))).map((row) => row.followerProfileId);
const votersOf = async (id: string) => (await test.db.select().from(clubPostUpvotes).where(eq(clubPostUpvotes.postId, id))).map((row) => row.voterProfileId);

describe("the team follows every new profile", () => {
  it("one a day from the first day, never in the first hour, each once", async () => {
    const { ids } = await team();
    const target = await business(NOW);
    expect(await teamFollowRound(after(0.5 * HOUR))).toEqual([]);
    expect(await teamFollowRound(after(HOUR), undefined, { firstOnly: true })).toEqual([target.id]);
    expect(await followersOf(target.id)).toEqual([ids[0]]);
    // The same day nothing more, from either job; the hourly one gives only the first.
    expect(await teamFollowRound(after(2 * HOUR))).toEqual([]);
    expect(await teamFollowRound(after(DAY), undefined, { firstOnly: true })).toEqual([]);
    expect(await teamFollowRound(after(DAY))).toEqual([target.id]);
    expect(await teamFollowRound(after(2 * DAY))).toEqual([target.id]);
    expect(await teamFollowRound(after(3 * DAY))).toEqual([]);
    expect((await followersOf(target.id)).sort()).toEqual([...ids].sort());
    const told = await test.db.select().from(clubNotifications).where(and(eq(clubNotifications.profileId, target.id), eq(clubNotifications.kind, "follow")));
    expect(told.map((row) => row.actorProfileId).sort()).toEqual([...ids].sort());
  });

  it("never the team's own profiles, a hidden one, or one of the same account", async () => {
    const { userId, ids } = await team();
    const hidden = await business(NOW);
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    const same = await business(NOW, userId);
    expect(await teamFollowRound(after(DAY))).toEqual([]);
    for (const id of [...ids, hidden.id, same.id]) expect(await followersOf(id)).toEqual([]);
  });

  it("does not follow again what a person unfollowed, now or before this release", async () => {
    const { userId, ids } = await team(1);
    const target = await business(NOW);
    await teamFollowRound(after(HOUR));
    expect(await toggleFollow(userId, ids[0], target.id)).toMatchObject({ ok: true, on: false, followers: 0 });
    expect(await teamFollowRound(after(5 * DAY))).toEqual([]);

    // By hand, taken back by hand: the record is written then too.
    const second = await business(NOW);
    await toggleFollow(userId, ids[0], second.id);
    expect(await teamFollowRound(after(DAY))).toEqual([]);
    await toggleFollow(userId, ids[0], second.id);
    await test.db.delete(clubNotifications).where(eq(clubNotifications.profileId, second.id));
    expect(await teamFollowRound(after(DAY))).toEqual([]);

    // Unfollowed before the record existed: only the old notification is left.
    const third = await business(NOW);
    await toggleFollow(userId, ids[0], third.id);
    await test.db.delete(clubFollows).where(eq(clubFollows.followedProfileId, third.id));
    expect(await teamFollowRound(after(DAY))).toEqual([]);
    expect(await test.db.select().from(clubTeamGestures).where(eq(clubTeamGestures.profileId, third.id))).toEqual([]);
  });

  it("catches up with the profiles from before, a limited number per run, the new ones first", async () => {
    await team(1);
    const old = [];
    for (let n = 0; n < TEAM_FOLLOW.catchUpPerRun + 2; n += 1) {
      const orgId = `org_${tag()}`;
      await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
      const userId = await person();
      await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
      const [row] = await test.db.insert(clubProfiles).values({ organizationId: orgId, handle: `old-${tag()}`, businessName: "Old", websiteUrl: "https://old.test/", createdVia: "sync", createdAt: after(-30 * DAY - n * HOUR) }).returning({ id: clubProfiles.id });
      old.push(row.id);
    }
    const fresh = await business(after(-DAY));
    // The hourly job leaves the old ones to the daily one.
    expect(await teamFollowRound(NOW, undefined, { firstOnly: true })).toEqual([fresh.id]);
    expect(await teamFollowRound(NOW)).toEqual(old.slice(0, TEAM_FOLLOW.catchUpPerRun));
    expect(await teamFollowRound(after(HOUR))).toEqual(old.slice(TEAM_FOLLOW.catchUpPerRun));
    expect(await teamFollowRound(after(2 * HOUR))).toEqual([]);
  });
});

describe("a member's other profiles can be followed", () => {
  it("as each of them, the two others are listed with Follow, on every list that has the button", async () => {
    const { userId, ids } = await team();
    const profiles = ids.map((id) => ({ id, handle: id.slice(0, 8), businessName: "B", logoUrl: null, visibility: "visible" as const, websiteId: null, organizationId: null }));
    for (const acting of profiles) {
      const viewer: ClubViewer = { signedIn: true, userId, profiles, acting, unread: 0 };
      const others = ids.filter((id) => id !== acting.id).sort();
      const sorted = (rows: { id: string }[]) => rows.map((row) => row.id).sort();
      // "Businesses you might like", Meet Businesses and "Discover businesses" leave out only the one acted as.
      expect(sorted(await businessesYouMightLike({ actingId: acting.id }))).toEqual(others);
      expect(sorted((await businessesToMeet(viewer, { locale: "en", type: "all" })).businesses)).toEqual(others);
      expect(sorted((await loadSideBoxes([acting.id])).discover)).toEqual(others);
      // Explore, the profile page and the posts ask viewerMarks which card is "Your profile".
      expect([...(await viewerMarks(viewer, { profileIds: sorted((await listDirectory({ limit: 10 })).entries) })).own]).toEqual([acting.id]);
      for (const id of others) expect(await toggleFollow(userId, acting.id, id)).toMatchObject({ ok: true, on: true });
      expect(await toggleFollow(userId, acting.id, acting.id)).toEqual({ ok: false, error: "own" });
      expect([...(await viewerMarks(viewer, { profileIds: ids })).following].sort()).toEqual(others);
      const list = await listConnections(acting.id, "following", { actingId: acting.id, profileIds: [acting.id] });
      expect(list.map((row) => [row.own, row.following])).toEqual([[false, true], [false, true]]);
    }
  });
});

describe("the team upvotes every post", () => {
  it("one a day, three in all, and never a post's own author", async () => {
    const { userId, ids } = await team();
    const author = await business(after(-20 * DAY));
    const post = await publish(author, NOW);
    const own = await publish({ userId, id: ids[0] }, NOW);
    expect(await teamPostUpvoteRound(after(0.5 * HOUR))).toEqual([]);
    expect((await teamPostUpvoteRound(after(HOUR), undefined, { firstOnly: true })).sort()).toEqual([post, own].sort());
    expect(await teamPostUpvoteRound(after(2 * HOUR))).toEqual([]);
    for (let day = 1; day <= 4; day += 1) await teamPostUpvoteRound(after(day * DAY));
    expect((await votersOf(post)).sort()).toEqual([...ids].sort());
    // The team's own post gets the other two.
    expect((await votersOf(own)).sort()).toEqual(ids.slice(1).sort());
  });

  it("leaves out deleted, removed and hidden profiles' posts and those older than the window", async () => {
    await team();
    const author = await business(after(-60 * DAY));
    const quiet = await business(after(-60 * DAY));
    const deleted = await publish(author, NOW);
    await deletePost(author.userId, deleted);
    const removed = await publish(author, NOW);
    await test.db.update(clubPosts).set({ removedAt: NOW }).where(eq(clubPosts.id, removed));
    await publish(quiet, NOW);
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, quiet.id));
    await publish(author, after(-(TEAM_POST_UPVOTE.windowDays + 1) * DAY));
    const recent = await publish(author, after(-20 * DAY));
    expect(await teamPostUpvoteRound(after(2 * HOUR))).toEqual([recent]);
  });

  it("earns nothing and tells nobody", async () => {
    await team();
    const author = await business(after(-20 * DAY));
    const post = await publish(author, NOW);
    await test.db.delete(clubActivityDays);
    const told = await test.db.select().from(clubNotifications);
    const points = await test.db.select().from(clubRpEvents);
    for (let day = 1; day <= 3; day += 1) await teamPostUpvoteRound(after(day * DAY));
    for (let day = 1; day <= 3; day += 1) await teamFollowRound(after(day * DAY));
    expect(await votersOf(post)).toHaveLength(3);
    expect(await test.db.select().from(clubActivityDays)).toEqual([]);
    expect(await test.db.select().from(clubRpEvents)).toHaveLength(points.length);
    expect((await test.db.select().from(clubNotifications)).filter((row) => row.kind !== "follow")).toHaveLength(told.length);
    expect(await profileStats(author.id)).toMatchObject({ postUpvotes: 0, followers: 0 });
    // A person's upvote and follow count as before.
    const reader = await business(NOW);
    const vote = await togglePostUpvote(reader.userId, post, undefined, reader.id);
    expect(vote).toMatchObject({ ok: true, on: true, count: 4 });
    await toggleFollow(reader.userId, reader.id, author.id);
    expect(await profileStats(author.id)).toMatchObject({ postUpvotes: 1, followers: 1 });
  });

  it("is shown but gives no place in Recommended or Trending", async () => {
    await team();
    const author = await business(after(-20 * DAY));
    const reader = await business(after(-20 * DAY));
    const at = new Date(Date.now() - 10 * HOUR);
    const liked = await publish(author, at, "Liked by a person");
    const other = await publish(author, new Date(at.getTime() + 1000), "Only the team");
    await togglePostUpvote(reader.userId, liked, undefined, reader.id);
    for (let day = 1; day <= 3; day += 1) await teamPostUpvoteRound(new Date(at.getTime() + day * DAY));
    const feed = await listFeed({ sort: "recommended", limit: 5 });
    expect(feed.map((post) => [post.id, post.upvotes])).toEqual([[liked, 4], [other, 3]]);
    expect((await topDiscussions({ limit: 5 })).map((post) => post.id)).toEqual([liked, other]);
  });

  it("stays away after a team member took it back, and an earlier reward is still withdrawn", async () => {
    const { userId, ids } = await team(1);
    const author = await business(after(-20 * DAY));
    const post = await publish(author, NOW);
    await teamPostUpvoteRound(after(HOUR));
    expect(await togglePostUpvote(userId, post, undefined, ids[0])).toMatchObject({ ok: true, on: false, count: 0 });
    expect(await teamPostUpvoteRound(after(3 * DAY))).toEqual([]);

    // Given by hand as one team profile, with another's automatic upvote on the post: taking it back takes its reward back.
    const two = await team(2);
    const second = await publish(author, NOW);
    const on = await togglePostUpvote(two.userId, second, undefined, two.ids[1]);
    if (!on.ok) throw new Error("vote");
    expect(await onPostUpvoteToggled({ voterUserId: two.userId, postId: second, on: true, voterProfileId: on.voterProfileId })).toBe("rewarded");
    await teamPostUpvoteRound(after(HOUR));
    const off = await togglePostUpvote(two.userId, second, undefined, two.ids[1]);
    if (!off.ok) throw new Error("vote");
    expect(await onPostUpvoteToggled({ voterUserId: two.userId, postId: second, on: false, voterProfileId: off.voterProfileId, withdrawn: off.withdrawn })).toBe("revoked");
  });
});
