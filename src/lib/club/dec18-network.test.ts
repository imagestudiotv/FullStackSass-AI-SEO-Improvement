import { randomUUID } from "node:crypto";

import { and, eq, ne } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubActivityDays, clubNotifications, clubPosts, clubProfiles, clubRpEvents, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * One account with several Network profiles (18 Dec 2026, migration 0128) on
 * the migrations' own database: votes belong to the profile, its sisters are
 * ordinary businesses, nothing between them earns anything; and the
 * administrator's top posts.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown, audited: [] as Record<string, unknown>[] }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin: async () => ({ email: "admin@repget.test" }) }));
vi.mock("@/lib/admin/audit", () => ({ recordAdminAction: async (entry: Record<string, unknown>) => void state.audited.push(entry) }));

import { setTopPosts } from "@/lib/admin/growth-club-top-posts";

import { addCommentAction } from "./engage-actions";
import { addComment, listComments, toggleCommentUpvote } from "./comments";
import { onPostUpvoteToggled } from "./engage-hooks";
import { createPost, deletePost, listFeed, togglePostUpvote, updatePost, upvotedPosts } from "./feed";
import { addFeedback, countFeedbackReceived, toggleFeedbackVote } from "./feedback";
import { createPollPost, pollsFor, votePoll } from "./polls";
import { ensureClubProfileForWebsite, listDirectory } from "./profiles";
import { saveTopPosts, topPostIds } from "./top-posts";
import { topDiscussions } from "./trending";
import { toggleFollow, toggleProfileUpvote, upvotesReceivedSince } from "./upvotes";
import { viewerMarks, type ClubViewer } from "./viewer";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  state.session = null;
  state.audited = [];
  await test.db.delete(clubPosts);
  await test.db.delete(clubProfiles);
});

/** One login with `count` profiles, the oldest first. */
async function account(count = 1) {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const profiles: string[] = [];
  for (let n = 0; n < count; n += 1) {
    const orgId = `org_${tag()}`;
    await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
    await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
    const domain = `biz-${tag()}.com`;
    const [site] = await test.db
      .insert(websites)
      .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things.", industry: "Photography", country: "Italy", status: "ready" })
      .returning({ id: websites.id });
    const profile = await ensureClubProfileForWebsite(site.id, "sync");
    await test.db.update(clubProfiles).set({ createdAt: new Date(Date.UTC(2026, 10, 1 + n)) }).where(eq(clubProfiles.id, profile!.id));
    profiles.push(profile!.id);
  }
  return { userId, profiles };
}

async function publish(who: { userId: string }, profileId: string, body = "Hello", at?: Date) {
  const post = await createPost({ userId: who.userId, profileId, body });
  if (!post.ok) throw new Error(post.error);
  if (at) await test.db.update(clubPosts).set({ createdAt: at }).where(eq(clubPosts.id, post.id));
  return post.id;
}

const viewerOf = (who: { userId: string; profiles: string[] }, acting: string): ClubViewer => {
  const profiles = who.profiles.map((id) => ({ id, handle: id.slice(0, 8), businessName: "B", logoUrl: null, visibility: "visible" as const, websiteId: null, organizationId: null }));
  return { signedIn: true, userId: who.userId, profiles, acting: profiles.find((profile) => profile.id === acting)!, unread: 0 };
};

/** What the profile was told, but for the welcome every new one gets. */
const notes = (profileId: string) =>
  test.db.select({ kind: clubNotifications.kind }).from(clubNotifications).where(and(eq(clubNotifications.profileId, profileId), ne(clubNotifications.kind, "welcome")));

describe("votes belong to the profile", () => {
  it("one per profile on a post, a profile, a comment and feedback", async () => {
    const [author, voter] = [await account(), await account(2)];
    const [first, second] = voter.profiles;
    const postId = await publish(author, author.profiles[0]);
    expect(await togglePostUpvote(voter.userId, postId, undefined, first)).toMatchObject({ on: true, count: 1 });
    expect(await togglePostUpvote(voter.userId, postId, undefined, second)).toMatchObject({ on: true, count: 2 });
    expect([...(await upvotedPosts(voter.userId, [postId], undefined, first))]).toEqual([postId]);
    expect(await togglePostUpvote(voter.userId, postId, undefined, first)).toMatchObject({ on: false, count: 1 });
    expect(await upvotedPosts(voter.userId, [postId], undefined, first)).toEqual(new Set());
    expect(await upvotedPosts(voter.userId, [postId], undefined, second)).toEqual(new Set([postId]));

    expect(await toggleProfileUpvote(voter.userId, author.profiles[0], undefined, first)).toMatchObject({ on: true, count: 1 });
    expect(await toggleProfileUpvote(voter.userId, author.profiles[0], undefined, second)).toMatchObject({ on: true, count: 2 });

    const comment = await addComment({ userId: author.userId, profileId: author.profiles[0], postId, body: "A note" });
    if (!comment.ok) throw new Error("comment");
    for (const [n, as] of voter.profiles.entries()) expect(await toggleCommentUpvote(voter.userId, comment.id, undefined, undefined, as)).toEqual({ ok: true, on: true, count: n + 1 });

    const other = await account();
    const feedback = await addFeedback({ userId: other.userId, authorProfileId: other.profiles[0], profileId: author.profiles[0], body: "Good work" });
    if (!feedback.ok) throw new Error("feedback");
    for (const [n, as] of voter.profiles.entries()) expect(await toggleFeedbackVote(voter.userId, feedback.id, undefined, as)).toEqual({ ok: true, on: true, count: n + 1 });
  });

  it("a poll vote too, never twice by the same one", async () => {
    const [author, voter] = [await account(), await account(2)];
    const poll = await createPollPost({ userId: author.userId, profileId: author.profiles[0], question: "Which?", options: ["A", "B"] });
    if (!poll.ok) throw new Error("poll");
    for (const [option, profileId] of voter.profiles.entries()) expect(await votePoll({ userId: voter.userId, profileId, postId: poll.id, option })).toMatchObject({ ok: true });
    expect(await votePoll({ userId: voter.userId, profileId: voter.profiles[0], postId: poll.id, option: 1 })).toMatchObject({ ok: false, error: "already" });
    expect((await pollsFor([poll.id], [voter.profiles[1]])).get(poll.id)).toMatchObject({ total: 2, mine: 1, author: false });
  });

  it("the account's, while it has no profile; then they are its first profile's", async () => {
    const author = await account();
    const lurker = await account(0);
    const postId = await publish(author, author.profiles[0]);
    expect(await togglePostUpvote(lurker.userId, postId)).toMatchObject({ on: true, count: 1, voterProfileId: null });
    const late = await account(1);
    await test.db.update(member).set({ userId: lurker.userId }).where(eq(member.userId, late.userId));
    // Taken back, not counted a second time.
    expect(await upvotedPosts(lurker.userId, [postId])).toEqual(new Set([postId]));
    expect(await togglePostUpvote(lurker.userId, postId)).toMatchObject({ on: false, count: 0 });
  });

  it("a profile that is not the member's is never used", async () => {
    const [author, voter, stranger] = [await account(), await account(), await account()];
    const postId = await publish(author, author.profiles[0]);
    expect(await togglePostUpvote(voter.userId, postId, undefined, stranger.profiles[0])).toMatchObject({ voterProfileId: voter.profiles[0] });
  });
});

describe("the account's other profiles", () => {
  it("are other businesses: only the acting one is one's own, all can be managed", async () => {
    const one = await account(2);
    const [first, second] = one.profiles;
    const postId = await publish(one, first);
    await toggleProfileUpvote(one.userId, first, undefined, second);
    const marks = await viewerMarks(viewerOf(one, second), { postIds: [postId], profileIds: one.profiles });
    expect(marks.own).toEqual(new Set([second]));
    expect(marks.manage).toEqual(new Set(one.profiles));
    expect(marks.upvotedProfiles).toEqual(new Set([first]));
    const comment = await addComment({ userId: one.userId, profileId: first, postId, body: "From the first" });
    expect(comment.ok).toBe(true);
    const [shown] = (await listComments([postId], { userId: one.userId, profileIds: [second], manageIds: one.profiles })).get(postId)!;
    expect(shown).toMatchObject({ own: false, manage: true });
    // Edited and deleted whichever profile one acts as.
    expect(await updatePost({ userId: one.userId, postId, body: "Changed" })).toMatchObject({ ok: true });
    expect(await deletePost(one.userId, postId)).toBeTruthy();
  });

  it("may follow, upvote, comment and give feedback, all shown, with no reputation, streak, notification or weight", async () => {
    const one = await account(2);
    const [first, second] = one.profiles;
    const postId = await publish(one, first);
    const vote = await togglePostUpvote(one.userId, postId, undefined, second);
    expect(vote).toMatchObject({ on: true, count: 1 });
    expect(await onPostUpvoteToggled({ voterUserId: one.userId, postId, on: true, voterProfileId: second })).toBe("ignored");
    expect(await toggleProfileUpvote(one.userId, first, undefined, second)).toMatchObject({ ok: true, on: true, count: 1 });
    expect(await toggleFollow(one.userId, second, first)).toMatchObject({ ok: true, on: true, followers: 1 });
    const comment = await addComment({ userId: one.userId, profileId: first, postId, body: "Mine" });
    if (!comment.ok) throw new Error("comment");
    expect((await addComment({ userId: one.userId, profileId: second, postId, parentId: comment.id, body: "A reply" })).ok).toBe(true);
    expect(await toggleCommentUpvote(one.userId, comment.id, undefined, undefined, second)).toEqual({ ok: true, on: true, count: 1 });
    expect((await addFeedback({ userId: one.userId, authorProfileId: second, profileId: first, body: "Recommended" })).ok).toBe(true);

    expect(await notes(first)).toEqual([]);
    expect(await test.db.select().from(clubRpEvents).where(eq(clubRpEvents.profileId, first))).toEqual([]);
    expect(await test.db.select().from(clubActivityDays).where(eq(clubActivityDays.profileId, first))).toEqual([]);
    expect(await countFeedbackReceived(first)).toBe(0);
    expect(await upvotesReceivedSince(new Date(0))).toEqual([]);
    // One's own page is for replies only, and one's own things are not upvoted by oneself.
    expect(await addFeedback({ userId: one.userId, authorProfileId: first, profileId: first, body: "Me" })).toMatchObject({ ok: false, error: "own" });
    expect(await toggleCommentUpvote(one.userId, comment.id, undefined, undefined, first)).toEqual({ ok: false, error: "own" });
    expect(await toggleProfileUpvote(one.userId, first, undefined, first)).toEqual({ ok: false, error: "own" });
    expect(await toggleFollow(one.userId, first, first)).toEqual({ ok: false, error: "own" });
  });

  it("do not lift each other in the feed, the trending posts or the directory; a stranger does", async () => {
    const [one, other, stranger] = [await account(3), await account(), await account()];
    const at = new Date(Date.now() - 60 * 60 * 1000);
    const lifted = await publish(one, one.profiles[0], "Lifted", at);
    const plain = await publish(other, other.profiles[0], "Plain", new Date(at.getTime() + 1000));
    for (const as of one.profiles.slice(1)) {
      await togglePostUpvote(one.userId, lifted, undefined, as);
      await toggleProfileUpvote(one.userId, one.profiles[0], undefined, as);
    }
    const feed = await listFeed({ sort: "recommended", limit: 10 });
    expect(feed.map((post) => [post.id, post.upvotes])).toEqual([
      [plain, 0],
      [lifted, 2],
    ]);
    expect((await topDiscussions({ limit: 10 })).map((post) => post.id)).toEqual([plain, lifted]);
    await toggleProfileUpvote(stranger.userId, other.profiles[0]);
    const directory = (await listDirectory({ limit: 20 })).entries.map((entry) => entry.id);
    expect(directory.indexOf(other.profiles[0])).toBeLessThan(directory.indexOf(one.profiles[0]));

    await togglePostUpvote(stranger.userId, lifted);
    expect((await listFeed({ sort: "recommended", limit: 10 })).map((post) => post.id)).toEqual([lifted, plain]);
  });

  it("reward a stranger's author once per login, however many of its profiles upvote", async () => {
    const [author, voter] = [await account(), await account(2)];
    const postId = await publish(author, author.profiles[0]);
    const results: string[] = [];
    const toggle = async (as: string) => {
      const result = await togglePostUpvote(voter.userId, postId, undefined, as);
      if (!result.ok) throw new Error("vote");
      results.push(await onPostUpvoteToggled({ voterUserId: voter.userId, postId, on: result.on, voterProfileId: result.voterProfileId, withdrawn: result.withdrawn }));
    };
    for (const as of voter.profiles) await toggle(as);
    expect(results).toEqual(["rewarded", "ignored"]);
    expect(await notes(author.profiles[0])).toEqual([{ kind: "post_upvote" }]);
    // The points stay while one of its profiles still upvotes, and go with the last.
    for (const as of voter.profiles) await toggle(as);
    expect(results.slice(2)).toEqual(["ignored", "revoked"]);
  });
});

describe("who a comment is written as", () => {
  it("is the chosen profile, and somebody else's is refused", async () => {
    const [one, stranger] = [await account(2), await account()];
    const postId = await publish(stranger, stranger.profiles[0]);
    state.session = { user: { id: one.userId } };
    expect(await addCommentAction({ postId, body: "As the second", parentId: null, asProfileId: one.profiles[1] })).toMatchObject({ ok: true });
    expect(await addCommentAction({ postId, body: "Forged", parentId: null, asProfileId: stranger.profiles[0] })).toEqual({ ok: false, error: "no_profile" });
    expect(await addCommentAction({ postId, body: "Forged", parentId: null, asProfileId: "not-a-profile" })).toEqual({ ok: false, error: "no_profile" });
    const list = (await listComments([postId])).get(postId)!;
    expect(list.map((comment) => [comment.body, comment.author.id])).toEqual([["As the second", one.profiles[1]]]);
  });
});

describe("the top posts", () => {
  it("come first in the chosen order, once, and skip what cannot be shown", async () => {
    const [one, other] = [await account(), await account()];
    const ids: string[] = [];
    for (let n = 0; n < 5; n += 1) ids.push(await publish(one, one.profiles[0], `Post ${n}`, new Date(Date.now() - (n + 1) * 60_000)));
    const hidden = await publish(other, other.profiles[0], "Of a business hidden later");
    const feed = async (options: object = {}) => (await listFeed({ sort: "recommended", limit: 20, ...options })).map((post) => post.id);
    expect(await saveTopPosts([ids[4], hidden, ids[2]], "admin@repget.test")).toEqual({ ok: true, before: [], after: [ids[4], hidden, ids[2]] });
    const first = await topPostIds();
    expect(first).toEqual([ids[4], hidden, ids[2]]);
    expect(await feed({ first })).toEqual([ids[4], hidden, ids[2], ids[0], ids[1], ids[3]]);
    // Page after page, nobody twice.
    const pages = [...(await feed({ first, limit: 2 })), ...(await feed({ first, limit: 2, offset: 2 })), ...(await feed({ first, limit: 2, offset: 4 }))];
    expect(new Set(pages).size).toBe(6);
    expect(await feed({ first, without: [ids[4]] })).toEqual([hidden, ids[2], ids[0], ids[1], ids[3]]);

    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, other.profiles[0]));
    await deletePost(one.userId, ids[4]);
    expect(await feed({ first: await topPostIds() })).toEqual([ids[2], ids[0], ids[1], ids[3]]);
    // A chosen post that is hidden may stay chosen; a new one must be one the feed shows.
    expect(await saveTopPosts([hidden, ids[0]], "admin@repget.test")).toMatchObject({ ok: true });
    expect(await saveTopPosts([ids[4]], "admin@repget.test")).toEqual({ ok: false, error: "post" });
  });

  it("are at most ten, and every change is audited", async () => {
    const one = await account();
    const ids: string[] = [];
    for (let n = 0; n < 11; n += 1) {
      const [row] = await test.db.insert(clubPosts).values({ profileId: one.profiles[0], body: `P ${n}`, userId: one.userId }).returning({ id: clubPosts.id });
      ids.push(row.id);
    }
    expect(await setTopPosts(ids)).toEqual({ ok: false, error: "At most 10 posts" });
    expect(await setTopPosts(["nonsense"])).toEqual({ ok: false, error: "Unknown post" });
    expect(state.audited).toEqual([]);
    expect(await setTopPosts(ids.slice(0, 10))).toEqual({ ok: true, data: { count: 10 } });
    expect(await setTopPosts([ids[1], ids[0], ids[1]])).toEqual({ ok: true, data: { count: 2 } });
    expect(await setTopPosts([])).toEqual({ ok: true, data: { count: 0 } });
    expect(await topPostIds()).toEqual([]);
    expect(state.audited.map((entry) => entry.action)).toEqual(Array(3).fill("club.top_posts_changed"));
    expect(state.audited[1]).toMatchObject({ detail: { before: ids.slice(0, 10), after: [ids[1], ids[0]] } });
  });
});
