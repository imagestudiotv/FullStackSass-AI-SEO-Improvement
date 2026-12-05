import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubPollVotes, clubPosts, clubProfiles, clubReports, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The feed gap build on a disposable database (the migrations, then
 * drizzle/pending/feed.sql through src/test/drafts.ts): photo, video and
 * background posts, editing (a poll locks once voted), "Hide from feed",
 * reports with a reason and context, nested replies, the poll author's
 * voter list and post impressions.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { addComment, listComments } from "./comments";
import { createPost, getPost, hidePost, listFeed, reportPost, updatePost } from "./feed";
import { createPollPost, pollsFor, votePoll } from "./polls";
import { postImpressions, profileImpressions, recordPostImpressions } from "./post-stats";
import { ensureClubProfileForWebsite } from "./profiles";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});

async function member_() {
  const ownerId = `u_${tag()}`;
  await test.db.insert(user).values({ id: ownerId, name: "Owner", email: `${ownerId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId: ownerId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things for people.", industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const created = await ensureClubProfileForWebsite(site.id, "sync");
  const [profile] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.id, created!.id));
  return { userId: ownerId, profileId: profile.id, name: profile.businessName };
}

describe("post content", () => {
  it("publishes photo, video and background posts, and refuses a background with media", async () => {
    const me = await member_();
    const photo = await createPost({ userId: me.userId, profileId: me.profileId, body: "", imageUrl: "https://s.test/network/posts/x.webp" });
    const video = await createPost({ userId: me.userId, profileId: me.profileId, body: "Tour", videoUrl: "https://s.test/v.mp4", videoName: "tour.mp4" });
    const bg = await createPost({ userId: me.userId, profileId: me.profileId, body: "Big news", background: "bg2" });
    expect(await createPost({ userId: me.userId, profileId: me.profileId, body: "x", background: "bg2", imageUrl: "https://s.test/a.webp" })).toEqual({ ok: false, error: "media" });
    expect(await createPost({ userId: me.userId, profileId: me.profileId, body: "x".repeat(501), background: "bg2" })).toEqual({ ok: false, error: "too_long" });
    const feed = await listFeed({ sort: "latest", limit: 10, profileId: me.profileId });
    const byId = new Map(feed.map((post) => [post.id, post]));
    expect(byId.get(photo.ok ? photo.id : "")).toMatchObject({ body: "", imageUrl: "https://s.test/network/posts/x.webp" });
    expect(byId.get(video.ok ? video.id : "")).toMatchObject({ videoUrl: "https://s.test/v.mp4", videoName: "tour.mp4" });
    expect(byId.get(bg.ok ? bg.id : "")).toMatchObject({ background: "bg2", editedAt: null });
  });

  it("lets the author edit a post, never someone else", async () => {
    const me = await member_();
    const other = await member_();
    const post = await createPost({ userId: me.userId, profileId: me.profileId, body: "First" });
    if (!post.ok) throw new Error("not posted");
    expect(await updatePost({ userId: other.userId, postId: post.id, body: "Hijack" })).toEqual({ ok: false, error: "not_found" });
    expect(await updatePost({ userId: me.userId, postId: post.id, body: "Second #Edit", background: "bg5" })).toEqual({ ok: true });
    const edited = await getPost(post.id);
    expect(edited).toMatchObject({ body: "Second #Edit", background: "bg5" });
    expect(edited?.editedAt).toBeInstanceOf(Date);
  });

  it("edits a poll until someone votes, then locks it, and shows the author who voted for what", async () => {
    const me = await member_();
    const voter = await member_();
    const poll = await createPollPost({ userId: me.userId, profileId: me.profileId, question: "Which?", options: ["SEO", "Ads"] });
    if (!poll.ok) throw new Error("no poll");
    expect(await updatePost({ userId: me.userId, postId: poll.id, body: "Which channel?", poll: { options: ["SEO", "Ads", "Social"] } })).toEqual({ ok: true });
    await votePoll({ userId: voter.userId, profileId: voter.profileId, postId: poll.id, option: 2 });
    expect(await updatePost({ userId: me.userId, postId: poll.id, body: "Changed", poll: { options: ["A", "B"] } })).toEqual({ ok: false, error: "poll_locked" });
    const authorView = (await pollsFor([poll.id], [me.profileId])).get(poll.id)!;
    expect(authorView.options).toEqual(["SEO", "Ads", "Social"]);
    expect(authorView.voters).toEqual([{ name: voter.name, handle: expect.any(String), option: 2 }]);
    const voterView = (await pollsFor([poll.id], [voter.profileId])).get(poll.id)!;
    expect(voterView.voters).toBeUndefined();
    expect((await test.db.select().from(clubPollVotes).where(eq(clubPollVotes.postId, poll.id))).length).toBe(1);
  });
});

describe("hiding and reporting", () => {
  it("leaves a hidden post out of that member's feed only", async () => {
    const me = await member_();
    const reader = await member_();
    const post = await createPost({ userId: me.userId, profileId: me.profileId, body: `Hide me ${tag()}` });
    if (!post.ok) throw new Error("not posted");
    expect(await hidePost(reader.userId, post.id)).toBe(true);
    expect(await hidePost(reader.userId, post.id)).toBe(true);
    const theirs = await listFeed({ sort: "latest", limit: 200, hiddenFor: reader.userId });
    const others = await listFeed({ sort: "latest", limit: 200, hiddenFor: me.userId });
    expect(theirs.some((row) => row.id === post.id)).toBe(false);
    expect(others.some((row) => row.id === post.id)).toBe(true);
  });

  it("stores the report's reason and context", async () => {
    const me = await member_();
    const reader = await member_();
    const post = await createPost({ userId: me.userId, profileId: me.profileId, body: "Buy now" });
    if (!post.ok) throw new Error("not posted");
    expect(await reportPost(reader.userId, post.id, "misleading", test.db, "Fake discount")).toBe("reported");
    const [row] = await test.db.select().from(clubReports).where(eq(clubReports.targetId, post.id));
    expect(row).toMatchObject({ reason: "misleading", context: "Fake discount" });
    const [counted] = await test.db.select({ n: clubPosts.reportCount }).from(clubPosts).where(eq(clubPosts.id, post.id));
    expect(counted.n).toBe(1);
  });
});

describe("the discussion", () => {
  it("nests replies under the comment they answer", async () => {
    const me = await member_();
    const a = await member_();
    const b = await member_();
    const post = await createPost({ userId: me.userId, profileId: me.profileId, body: "Thread" });
    if (!post.ok) throw new Error("not posted");
    const first = await addComment({ userId: a.userId, profileId: a.profileId, postId: post.id, body: "Root" });
    if (!first.ok) throw new Error("no comment");
    const reply = await addComment({ userId: b.userId, profileId: b.profileId, postId: post.id, parentId: first.id, body: "Reply" });
    if (!reply.ok) throw new Error("no reply");
    const deeper = await addComment({ userId: a.userId, profileId: a.profileId, postId: post.id, parentId: reply.id, body: "Reply to the reply" });
    if (!deeper.ok) throw new Error("no deeper reply");
    const list = (await listComments([post.id])).get(post.id)!;
    expect(list.find((c) => c.id === deeper.id)?.parentId).toBe(reply.id);
  });
});

describe("impressions", () => {
  it("counts per post per day and sums a profile's over a period", async () => {
    const me = await member_();
    const one = await createPost({ userId: me.userId, profileId: me.profileId, body: "One" });
    const two = await createPost({ userId: me.userId, profileId: me.profileId, body: "Two" });
    if (!one.ok || !two.ok) throw new Error("not posted");
    const day1 = new Date("2026-12-01T10:00:00Z");
    const day2 = new Date("2026-12-02T10:00:00Z");
    await recordPostImpressions([one.id, two.id, one.id], test.db, day1);
    await recordPostImpressions([one.id], test.db, day1);
    await recordPostImpressions([one.id], test.db, day2);
    const counts = await postImpressions([one.id, two.id]);
    expect(counts.get(one.id)).toBe(3);
    expect(counts.get(two.id)).toBe(1);
    expect(await profileImpressions(me.profileId, null, day2)).toBe(4);
    expect(await profileImpressions(me.profileId, day2, day2)).toBe(1);
    expect(await profileImpressions(me.profileId, null, day1)).toBe(3);
  });
});
