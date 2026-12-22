import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubComments, clubNotifications, clubPosts, clubProfiles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Daniel's ticket of 22 Dec 2026 on the migrations' own database (PGlite).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { addComment } from "./comments";
import { createPost, getPost, setPostRemoved, updatePost } from "./feed";
import { createKindPost, updateKindPost } from "./kind-posts";
import { createPollPost, votePoll } from "./polls";
import { mentionToken } from "./mention-rules";
import { mentionedProfileHandle, suggestMentions } from "./mentions";
import { removeOwnTag, setPostTags } from "./post-tags";
import { ensureClubProfileForWebsite } from "./profiles";
import { TAGS_MAX } from "./tag-rules";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const NOW = new Date("2026-12-22T10:00:00Z");
const minutes = (n: number) => new Date(NOW.getTime() + n * 60 * 1000);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  test = await createTestDb();
  state.db = test.db;
});

async function business(name?: string, same?: { userId: string; orgId: string }) {
  const userId = same?.userId ?? `u_${tag()}`;
  const orgId = same?.orgId ?? `org_${tag()}`;
  if (!same) {
    await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
    await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
    await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  }
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: name ?? `Brand ${tag()}`, description: "We make things.", industry: "Crafts", country: "Norway", language: "en", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  const [row] = await test.db.select({ handle: clubProfiles.handle, name: clubProfiles.businessName }).from(clubProfiles).where(eq(clubProfiles.id, profile!.id));
  return { userId, orgId, id: profile!.id, ...row };
}

const idOf = (result: { ok: boolean; id?: string; error?: string }) => {
  if (!result.ok || !result.id) throw new Error(result.error ?? "not created");
  return result.id;
};

describe("editing within 30 minutes (22 Dec 2026)", () => {
  it("lets the author edit a post until 30 minutes after publishing, then refuses", async () => {
    const one = await business();
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "First", now: NOW }));
    expect(await updatePost({ userId: one.userId, postId: id, body: "Second", now: minutes(29.99) })).toEqual({ ok: true });
    // An edit does not move the window.
    expect(await updatePost({ userId: one.userId, postId: id, body: "Third", now: minutes(30) })).toEqual({ ok: false, error: "edit_closed" });
    expect(await updatePost({ userId: one.userId, postId: id, body: "Third", now: minutes(60 * 24) })).toEqual({ ok: false, error: "edit_closed" });
    expect((await getPost(id))?.body).toBe("Second");
  });

  it("asks who may edit first: a stranger still gets not_found", async () => {
    const [one, other] = [await business(), await business()];
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "Mine", now: NOW }));
    expect(await updatePost({ userId: other.userId, postId: id, body: "Hijack", now: minutes(1) })).toEqual({ ok: false, error: "not_found" });
    expect(await updatePost({ userId: other.userId, postId: id, body: "Hijack", now: minutes(31) })).toEqual({ ok: false, error: "not_found" });
  });

  it("keeps a poll editable only within the window and before the first vote", async () => {
    const [one, voter] = [await business(), await business()];
    const id = idOf(await createPollPost({ userId: one.userId, profileId: one.id, question: "Which?", options: ["A", "B"], now: NOW }));
    expect(await updatePost({ userId: one.userId, postId: id, body: "Which one?", poll: { options: ["A", "B", "C"] }, now: minutes(10) })).toEqual({ ok: true });
    expect(await updatePost({ userId: one.userId, postId: id, body: "Late", poll: { options: ["A", "B"] }, now: minutes(45) })).toEqual({ ok: false, error: "edit_closed" });
    const fresh = idOf(await createPollPost({ userId: one.userId, profileId: one.id, question: "Other?", options: ["A", "B"], now: NOW }));
    await votePoll({ userId: voter.userId, profileId: voter.id, postId: fresh, option: 0, now: minutes(1) });
    expect(await updatePost({ userId: one.userId, postId: fresh, body: "Changed", poll: { options: ["A", "B"] }, now: minutes(2) })).toEqual({ ok: false, error: "poll_locked" });
  });

  it("applies to the posts with their own fields too", async () => {
    const one = await business();
    const launch = { kind: "launch" as const, title: "New shop", body: "Open today.", link: "https://shop.example" };
    const id = idOf(await createKindPost({ userId: one.userId, profileId: one.id, post: launch, now: NOW }));
    expect(await updateKindPost({ userId: one.userId, postId: id, post: { ...launch, title: "Newer shop" }, now: minutes(5) })).toEqual({ ok: true });
    expect(await updateKindPost({ userId: one.userId, postId: id, post: { ...launch, title: "Too late" }, now: minutes(30) })).toEqual({ ok: false, error: "edit_closed" });
    expect((await getPost(id))?.title).toBe("Newer shop");
  });

  it("does not limit an administrator's moderation", async () => {
    const one = await business();
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "Old", now: minutes(-60 * 24 * 30) }));
    expect(await setPostRemoved(id, true, "admin@example.test")).toBe(true);
    expect((await test.db.select({ removedBy: clubPosts.removedBy }).from(clubPosts).where(eq(clubPosts.id, id)))[0].removedBy).toBe("admin@example.test");
    expect(await setPostRemoved(id, false, "admin@example.test")).toBe(true);
  });
});

describe("@mentions (22 Dec 2026)", () => {
  const notices = async (profileId: string) => test.db.select({ kind: clubNotifications.kind, actor: clubNotifications.actorProfileId, data: clubNotifications.data, postId: clubNotifications.postId }).from(clubNotifications).where(eq(clubNotifications.profileId, profileId));
  const mentionsOf = async (profileId: string) => (await notices(profileId)).filter((row) => row.kind === "mention");

  it("saves the real name, links by id, and tells the business once per post", async () => {
    const [writer, studio] = [await business(), await business("Lakeside Studio")];
    const text = `Shot with ${mentionToken({ id: studio.id, name: "Someone Famous" })} today`;
    const id = idOf(await createPost({ userId: writer.userId, profileId: writer.id, body: text, now: NOW }));
    expect((await getPost(id))?.body).toBe(`Shot with ${mentionToken({ id: studio.id, name: studio.name })} today`);
    expect(await mentionsOf(studio.id)).toEqual([{ kind: "mention", actor: writer.id, data: { on: "post" }, postId: id }]);
    // An edit that keeps the mention tells nobody again.
    expect(await updatePost({ userId: writer.userId, postId: id, body: `${(await getPost(id))!.body} again`, now: minutes(1) })).toEqual({ ok: true });
    expect(await mentionsOf(studio.id)).toHaveLength(1);
    expect(await mentionedProfileHandle(studio.id)).toBe(studio.handle);
  });

  it("never tells the writer's own profiles, and leaves hidden or unknown profiles as plain text", async () => {
    const writer = await business("Writer One");
    const sibling = await business("Writer Two", { userId: writer.userId, orgId: writer.orgId });
    const hidden = await business("Hidden Shop");
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    const ghost = "99999999-9999-4999-8999-999999999999";
    const text = [writer, sibling, hidden].map((one) => mentionToken({ id: one.id, name: one.name })).join(" ") + ` ${mentionToken({ id: ghost, name: "Ghost" })}`;
    const id = idOf(await createPost({ userId: writer.userId, profileId: writer.id, body: text, now: NOW }));
    const saved = (await getPost(id))!.body;
    expect(saved).toContain(mentionToken({ id: sibling.id, name: "Writer Two" }));
    expect(saved).toContain("@Hidden Shop");
    expect(saved).not.toContain(hidden.id);
    expect(saved).toContain("@Ghost");
    expect(await mentionsOf(writer.id)).toEqual([]);
    expect(await mentionsOf(sibling.id)).toEqual([]);
    expect(await mentionsOf(hidden.id)).toEqual([]);
    expect(await mentionedProfileHandle(hidden.id)).toBeNull();
  });

  it("works in comments, once per comment", async () => {
    const [writer, commenter, studio] = [await business(), await business(), await business("Comment Studio")];
    const postId = idOf(await createPost({ userId: writer.userId, profileId: writer.id, body: "Which camera?", now: NOW }));
    const comment = await addComment({ userId: commenter.userId, profileId: commenter.id, postId, body: `Ask ${mentionToken({ id: studio.id, name: "x" })}`, now: minutes(2) });
    expect(comment.ok).toBe(true);
    const [row] = await test.db.select({ body: clubComments.body }).from(clubComments).where(eq(clubComments.postId, postId));
    expect(row.body).toBe(`Ask ${mentionToken({ id: studio.id, name: "Comment Studio" })}`);
    expect(await mentionsOf(studio.id)).toEqual([{ kind: "mention", actor: commenter.id, data: { on: "comment" }, postId }]);
  });

  it("suggests visible businesses by the start of a name or a word, not hidden ones", async () => {
    const [shown, word, hidden] = [await business("Zebra Photo House"), await business("Old Zebra Bakery"), await business("Zebra Hidden")];
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    const found = await suggestMentions("zebra");
    expect(found.map((row) => row.id)).toEqual([shown.id, word.id]);
    expect(found[0]).toMatchObject({ businessName: "Zebra Photo House", handle: shown.handle });
    expect(await suggestMentions("  ")).toEqual([]);
  });
});

describe("tagging businesses on a post (22 Dec 2026)", () => {
  const tagNotices = async (profileId: string) => (await test.db.select({ kind: clubNotifications.kind, actor: clubNotifications.actorProfileId, postId: clubNotifications.postId }).from(clubNotifications).where(eq(clubNotifications.profileId, profileId))).filter((row) => row.kind === "tag");

  it("tags visible businesses, never the author, shows them in order and tells each once", async () => {
    const author = await business("Lake Studio");
    const sibling = await business("Lake Studio Two", { userId: author.userId, orgId: author.orgId });
    const [first, second, hidden] = [await business("First Partner"), await business("Second Partner"), await business("Hidden Partner")];
    await test.db.update(clubProfiles).set({ visibility: "hidden" }).where(eq(clubProfiles.id, hidden.id));
    const postId = idOf(await createPost({ userId: author.userId, profileId: author.id, body: "Wedding day", now: NOW }));
    const tagged = await setPostTags({ userId: author.userId, postId, profileIds: [second.id, author.id, first.id, hidden.id, "nope", second.id, sibling.id] });
    expect(tagged).toEqual([second.id, first.id, sibling.id]);
    expect((await getPost(postId))?.tags?.map((tag) => tag.businessName)).toEqual(["Second Partner", "First Partner", "Lake Studio Two"]);
    expect(await tagNotices(first.id)).toEqual([{ kind: "tag", actor: author.id, postId }]);
    expect(await tagNotices(sibling.id)).toEqual([]);
    // Setting them again (an edit) tells nobody twice; a tag taken off by the author goes.
    expect(await setPostTags({ userId: author.userId, postId, profileIds: [first.id] })).toEqual([first.id]);
    expect(await tagNotices(first.id)).toHaveLength(1);
    expect((await getPost(postId))?.tags?.map((tag) => tag.id)).toEqual([first.id]);
  });

  it("refuses a stranger, caps the count and lets a tagged business take its tag off for good", async () => {
    const [author, stranger, tagged] = [await business(), await business(), await business("Tagged Shop")];
    const postId = idOf(await createPost({ userId: author.userId, profileId: author.id, body: "Hello", now: NOW }));
    expect(await setPostTags({ userId: stranger.userId, postId, profileIds: [tagged.id] })).toEqual([]);
    const many = [];
    for (let n = 0; n < TAGS_MAX + 2; n += 1) many.push((await business()).id);
    expect(await setPostTags({ userId: author.userId, postId, profileIds: many })).toHaveLength(TAGS_MAX);
    expect(await setPostTags({ userId: author.userId, postId, profileIds: [tagged.id] })).toEqual([tagged.id]);
    expect(await removeOwnTag({ userId: stranger.userId, postId, profileId: tagged.id })).toBe(false);
    expect(await removeOwnTag({ userId: tagged.userId, postId, profileId: tagged.id })).toBe(true);
    expect(await removeOwnTag({ userId: tagged.userId, postId, profileId: tagged.id })).toBe(false);
    expect((await getPost(postId))?.tags).toEqual([]);
    // The author's next edit does not put it back.
    expect(await setPostTags({ userId: author.userId, postId, profileIds: [tagged.id] })).toEqual([]);
    expect((await getPost(postId))?.tags).toEqual([]);
  });
});

describe("photos and videos in the same post (22 Dec 2026)", () => {
  it("stores the mix in its order and reads each item's kind back", async () => {
    const one = await business();
    const photo = { url: `https://cdn.example.test/network/posts/${one.id}/a.webp`, thumbUrl: null, width: 800, height: 600, alt: "A shelf" };
    const video = { url: `https://store.example.test/video-files/network-${one.id}/media/1766400000000-clip-p720x1280.mp4`, thumbUrl: null, width: null, height: null, alt: null, kind: "video" as const };
    const id = idOf(await createPost({ userId: one.userId, profileId: one.id, body: "New in", images: [video, photo], now: NOW }));
    const post = await getPost(id);
    expect(post?.imageUrl).toBe(photo.url);
    expect(post?.images?.map((item) => [item.url, item.kind ?? "photo"])).toEqual([
      [video.url, "video"],
      [photo.url, "photo"],
    ]);
    expect(post?.images?.[0]).toMatchObject({ thumbUrl: video.url.replace(/\.mp4$/, ".jpg"), width: 720, height: 1280 });
    expect(post?.images?.[1]).not.toHaveProperty("kind");
  });
});
