import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/lib/db/auth-tables";
import { blogComments, blogPosts, blogProfiles, clubNotifications, clubProfiles, member, organization } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The blog's replies and "Commenting as" (18 Dec 2026, migration 0128): one
 * level, the comments' own limits, a removed comment that keeps its replies
 * readable, a Network name that cannot be borrowed, and the Network's "reply"
 * notification.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));

import { addComment, COMMENT_RATE, deleteOwnComment, postEngagement } from "@/lib/blog/engagement";
import { postComment } from "@/lib/blog/engagement-actions";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  state.session = null;
});

async function person(name = "Ana Member") {
  const id = `u_${tag()}`;
  await test.db.insert(user).values({ id, name, email: `${id}@example.test` });
  return id;
}

async function business(userId: string, name: string, visibility: "visible" | "hidden" = "visible") {
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const [row] = await test.db
    .insert(clubProfiles)
    .values({ organizationId: orgId, handle: `biz-${tag()}`, businessName: name, visibility, logoUrl: "https://cdn.example/logo.webp" } as typeof clubProfiles.$inferInsert)
    .returning({ id: clubProfiles.id, handle: clubProfiles.handle });
  return row;
}

async function post() {
  const slug = `post-${tag()}`;
  const [row] = await test.db
    .insert(blogPosts)
    .values({ slug, title: "Post", description: "About", category: "Guides", author: "RepGet team", bodyHtml: "<p>Text</p>", status: "published", publishedAt: new Date() })
    .returning({ id: blogPosts.id });
  return { id: row.id, slug };
}

const write = async (input: Parameters<typeof addComment>[0]) => {
  const result = await addComment(input);
  if (!result.ok) throw new Error(result.reason);
  return result.commentId;
};
const notes = (profileId: string) => test.db.select({ kind: clubNotifications.kind, actor: clubNotifications.actorProfileId, data: clubNotifications.data }).from(clubNotifications).where(eq(clubNotifications.profileId, profileId));

describe("replies", () => {
  it("are one level deep and only on a shown comment of the same discussion", async () => {
    const [a, b] = [await person(), await person("Ben Reader")];
    const [one, other] = [await post(), await post()];
    const first = await write({ userId: a, postId: one.id, body: "First" });
    const reply = await write({ userId: b, postId: one.id, body: "A reply", parentId: first });
    const deeper = await write({ userId: a, postId: one.id, body: "A reply to the reply", parentId: reply });
    const { comments } = await postEngagement(one.id, b);
    expect(new Map(comments.map((comment) => [comment.id, comment.parentId]))).toEqual(
      new Map([
        [first, null],
        [reply, first],
        [deeper, first],
      ]),
    );
    expect(comments.find((comment) => comment.id === reply)).toMatchObject({ own: true, authorName: "Ben Reader" });

    for (const parentId of ["nonsense", randomUUID()]) expect(await addComment({ userId: b, postId: one.id, body: "x", parentId })).toEqual({ ok: false, reason: "parent" });
    expect(await addComment({ userId: b, postId: other.id, body: "x", parentId: first })).toEqual({ ok: false, reason: "parent" });
    await deleteOwnComment(b, reply);
    expect(await addComment({ userId: a, postId: one.id, body: "x", parentId: reply })).toEqual({ ok: false, reason: "parent" });
  });

  it("stay readable under a removed or deleted comment, without its words", async () => {
    const [a, b] = [await person("Removed Author"), await person()];
    const { id } = await post();
    const [removed, deleted, alone] = [await write({ userId: a, postId: id, body: "Removed words" }), await write({ userId: a, postId: id, body: "Deleted words" }), await write({ userId: a, postId: id, body: "Nobody answered" })];
    const replies = [await write({ userId: b, postId: id, body: "Reply 1", parentId: removed }), await write({ userId: b, postId: id, body: "Reply 2", parentId: deleted })];
    await test.db.update(blogComments).set({ removedAt: new Date(), removedBy: "admin@repget.test" }).where(eq(blogComments.id, removed));
    await deleteOwnComment(a, deleted);
    await deleteOwnComment(a, alone);
    const { comments } = await postEngagement(id, a);
    expect(new Set(comments.map((comment) => comment.id))).toEqual(new Set([removed, deleted, ...replies]));
    for (const gone of [removed, deleted]) {
      expect(comments.find((comment) => comment.id === gone)).toEqual({ id: gone, createdAt: expect.any(String), parentId: null, authorName: "", body: "", upvotes: 0, upvoted: false, own: false, gone: true });
    }
    expect(JSON.stringify(comments)).not.toContain("words");
    // Once the last reply goes, so does the place.
    for (const reply of replies) await deleteOwnComment(b, reply);
    expect((await postEngagement(id, a)).comments).toEqual([]);
  });

  it("count with the comments: length and rate, whatever name they are written under", async () => {
    const a = await person();
    const shop = await business(a, "Shop Example");
    const { id } = await post();
    const first = await write({ userId: a, postId: id, body: "1" });
    expect(await addComment({ userId: a, postId: id, body: " ", parentId: first })).toEqual({ ok: false, reason: "empty" });
    expect(await addComment({ userId: a, postId: id, body: "x".repeat(751), parentId: first })).toEqual({ ok: false, reason: "too_long" });
    for (let n = 1; n < COMMENT_RATE[0].max; n += 1) await write({ userId: a, postId: id, body: `${n}`, parentId: first, clubProfileId: n % 2 ? shop.id : null });
    expect(await addComment({ userId: a, postId: id, body: "one more", parentId: first, clubProfileId: shop.id })).toEqual({ ok: false, reason: "rate_limited" });
  });
});

describe("commenting as", () => {
  it("shows the chosen profile's name, picture and page, and never the account's name", async () => {
    const a = await person("Private Name");
    const shop = await business(a, "Shop Example");
    const { id } = await post();
    await write({ userId: a, postId: id, body: "As the shop", clubProfileId: shop.id });
    const state = await postEngagement(id, null);
    expect(state.comments[0]).toMatchObject({ authorName: "Shop Example", profile: { pictureUrl: "https://cdn.example/logo.webp", href: `/@${shop.handle}`, external: false } });
    expect(JSON.stringify(state)).not.toContain("Private");
    // The page's public state names no writers.
    expect(state).not.toHaveProperty("writers");
    // A profile hidden since keeps the name it wrote under, without picture or link.
    await test.db.update(clubProfiles).set({ visibility: "hidden", businessName: "Renamed" }).where(eq(clubProfiles.id, shop.id));
    const hidden = (await postEngagement(id, null)).comments[0];
    expect(hidden.authorName).toBe("Shop Example");
    expect(hidden.profile).toBeUndefined();
    await test.db.delete(clubProfiles).where(eq(clubProfiles.id, shop.id));
    expect((await postEngagement(id, null)).comments[0].authorName).toBe("Shop Example");
  });

  it("offers the account's own name and its visible profiles", async () => {
    const a = await person("Ana Member");
    const shop = await business(a, "Shop Example");
    await business(a, "Hidden One", "hidden");
    const { id } = await post();
    expect((await postEngagement(id, a)).writers).toEqual({ account: expect.stringContaining("Ana"), profiles: [{ id: shop.id, name: "Shop Example", pictureUrl: "https://cdn.example/logo.webp" }] });
  });

  it("cannot be somebody else's, a hidden or an unknown profile", async () => {
    const [a, b] = [await person(), await person()];
    const theirs = await business(b, "Their Shop");
    const hidden = await business(a, "Hidden One", "hidden");
    const { id } = await post();
    for (const clubProfileId of [theirs.id, hidden.id, randomUUID(), "nonsense"]) expect(await addComment({ userId: a, postId: id, body: "x", clubProfileId })).toEqual({ ok: false, reason: "profile" });
    state.session = { user: { id: a } };
    expect(await postComment(id, "x", { asProfileId: theirs.id })).toEqual({ ok: false, error: "profile" });
    expect((await postEngagement(id, a)).comments).toEqual([]);
    const mine = await business(a, "Mine");
    expect(await postComment(id, "As mine", { asProfileId: mine.id })).toMatchObject({ ok: true, data: { comments: [{ authorName: "Mine", own: true }] } });
  });
});

describe("the reply's notification", () => {
  it("goes to the profile the comment was written as, with the page, and not inside one account", async () => {
    const [a, b] = [await person(), await person("Ben Reader")];
    const [first, second] = [await business(a, "First"), await business(a, "Second")];
    const theirs = await business(b, "Their Shop");
    const one = await post();
    const asSecond = await write({ userId: a, postId: one.id, body: "As the second", clubProfileId: second.id });
    const asAccount = await write({ userId: a, postId: one.id, body: "As myself" });
    await write({ userId: b, postId: one.id, body: "Answer", parentId: asSecond, clubProfileId: theirs.id });
    expect(await notes(second.id)).toEqual([{ kind: "reply", actor: theirs.id, data: { name: "Their Shop", path: expect.stringMatching(new RegExp(`${one.slug}#comments$`)) } }]);
    await write({ userId: b, postId: one.id, body: "Answer", parentId: asAccount });
    expect(await notes(first.id)).toEqual([{ kind: "reply", actor: null, data: { name: expect.stringContaining("Ben"), path: expect.any(String) } }]);
    // Oneself, as either profile; and a member without one hears nothing.
    await write({ userId: a, postId: one.id, body: "Self", parentId: asAccount, clubProfileId: second.id });
    expect(await notes(first.id)).toHaveLength(1);
    const lurker = await person();
    const quiet = await write({ userId: lurker, postId: one.id, body: "No profile" });
    await write({ userId: b, postId: one.id, body: "Answer", parentId: quiet });
  });
});

describe("the blog team's comments", () => {
  it("keep their profile, and can be answered", async () => {
    const [team, a] = [await person(), await person()];
    const [profile] = await test.db.insert(blogProfiles).values({ ownerUserId: team, slug: `brand-${tag()}`, name: "Brightframe Studio", role: "partner", linkUrl: "https://shop.example" }).returning({ id: blogProfiles.id });
    const one = await post();
    const [row] = await test.db.select({ discussionId: blogPosts.discussionId }).from(blogPosts).where(eq(blogPosts.id, one.id));
    const [comment] = await test.db
      .insert(blogComments)
      .values({ postId: one.id, discussionId: row.discussionId, userId: team, profileId: profile.id, body: "From the team" })
      .returning({ id: blogComments.id });
    const reply = await write({ userId: a, postId: one.id, body: "Thanks", parentId: comment.id });
    const { comments } = await postEngagement(one.id, team);
    expect(comments.find((item) => item.id === comment.id)).toMatchObject({ authorName: "Brightframe Studio", badge: "partner", own: false });
    expect(comments.find((item) => item.id === reply)).toMatchObject({ parentId: comment.id });
  });
});
