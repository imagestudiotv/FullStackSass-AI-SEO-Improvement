import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubPostImages, clubPosts, clubProfiles, networkShares, platformControls, socialSuggestions, videoIdeas, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * "RepGet Network" as a place to publish (client, 22 Dec 2026) on a
 * disposable database: one click puts a video or the slides on the website's
 * own Network profile through lib/club/publish-from-social.ts, once - a
 * second click, or two at once, never makes a second post - and slides keep
 * to the Network's photo rule (Admin switch network_multi_photo).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { ensureClubProfileForWebsite } from "@/lib/club/profiles";

import { ideaMedia, networkShareState, shareIdeaToNetwork, shareSuggestionToNetwork, SOCIAL_SOURCE, suggestionPost } from "./network-share";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-network-share");
  test = await createTestDb();
  state.db = test.db;
});

async function site(withProfile = true) {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [row] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Sunny Bakery ${tag()}`, description: "Bread and cakes made every morning.", industry: "Food", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  if (withProfile) await ensureClubProfileForWebsite(row.id, "sync");
  return { userId, websiteId: row.id };
}

async function idea(websiteId: string, values: Partial<typeof videoIdeas.$inferInsert>) {
  const [row] = await test.db
    .insert(videoIdeas)
    .values({ websiteId, day: "2026-12-22", style: "pastel", language: "en", title: "Morning bread", caption: "Fresh bread every morning #bakery", script: {}, status: "ready", ...values })
    .returning({ id: videoIdeas.id });
  return row.id;
}

async function multiPhoto(enabled: boolean) {
  await test.db
    .insert(platformControls)
    .values({ key: "network_multi_photo", enabled })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled } });
}

describe("ideaMedia", () => {
  it("turns slides into photos and a reel into a video, and nothing unfinished", () => {
    expect(ideaMedia({ format: "carousel", videoUrl: null, slideUrls: ["https://s.test/1.png", "", "https://s.test/2.png"], coverUrl: null, title: "T" })).toEqual({ kind: "photos", urls: ["https://s.test/1.png", "https://s.test/2.png"], alt: "T" });
    expect(ideaMedia({ format: "reel", videoUrl: "https://s.test/v.mp4", slideUrls: null, coverUrl: "https://s.test/c.jpg", title: "T" })).toEqual({ kind: "video", url: "https://s.test/v.mp4", coverUrl: "https://s.test/c.jpg", name: "T" });
    expect(ideaMedia({ format: "story", videoUrl: "https://s.test/s.mp4", slideUrls: null, coverUrl: null, title: "T" })).toMatchObject({ kind: "video" });
    expect(ideaMedia({ format: "reel", videoUrl: null, slideUrls: null, coverUrl: null, title: "T" })).toBeNull();
    expect(ideaMedia({ format: "carousel", videoUrl: null, slideUrls: [], coverUrl: null, title: "T" })).toBeNull();
  });
});

describe("shareIdeaToNetwork", () => {
  it("posts a video on the website's own profile once, and a second click does not post again", async () => {
    const me = await site();
    const ideaId = await idea(me.websiteId, { videoUrl: "https://s.test/v.mp4", coverUrl: "https://s.test/c.jpg" });
    const first = await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId, userId: me.userId });
    expect(first).toMatchObject({ ok: true, trimmed: 0 });
    if (!first.ok) throw new Error("not posted");
    const [post] = await test.db.select().from(clubPosts).where(eq(clubPosts.id, first.postId));
    const [profile] = await test.db.select().from(clubProfiles).where(eq(clubProfiles.websiteId, me.websiteId));
    expect(post).toMatchObject({ profileId: profile.id, userId: me.userId, body: "Fresh bread every morning #bakery", videoUrl: "https://s.test/v.mp4", videoCoverUrl: "https://s.test/c.jpg" });

    expect(await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId, userId: me.userId })).toEqual({ ok: false, error: "already_shared" });
    const posts = await test.db.select({ id: clubPosts.id }).from(clubPosts).where(eq(clubPosts.profileId, profile.id));
    expect(posts).toHaveLength(1);
    expect(await networkShareState(me.websiteId, ideaId)).toMatchObject({ profile: { name: profile.businessName }, shared: { postId: first.postId } });
  });

  it("makes one post of two clicks at once", async () => {
    const me = await site();
    const ideaId = await idea(me.websiteId, { videoUrl: "https://s.test/v2.mp4" });
    const results = await Promise.all([1, 2].map(() => shareIdeaToNetwork({ websiteId: me.websiteId, ideaId, userId: me.userId })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const shares = await test.db.select().from(networkShares).where(eq(networkShares.sourceId, ideaId));
    expect(shares).toHaveLength(1);
  });

  it("posts all slides as photos with the multi-photo switch on, and only the first with it off", async () => {
    const me = await site();
    const slides = ["https://s.test/1.png", "https://s.test/2.png", "https://s.test/3.png"];
    await multiPhoto(true);
    const many = await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId: await idea(me.websiteId, { format: "carousel", slideUrls: slides }), userId: me.userId });
    if (!many.ok) throw new Error("not posted");
    expect(many.trimmed).toBe(0);
    expect((await test.db.select().from(clubPostImages).where(eq(clubPostImages.postId, many.postId))).map((image) => image.url).sort()).toEqual(slides);

    await multiPhoto(false);
    const one = await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId: await idea(me.websiteId, { format: "carousel", slideUrls: slides, title: "Second" }), userId: me.userId });
    if (!one.ok) throw new Error("not posted");
    expect(one.trimmed).toBe(2);
    const [post] = await test.db.select().from(clubPosts).where(eq(clubPosts.id, one.postId));
    expect(post.imageUrl).toBe(slides[0]);
    expect(await test.db.select().from(clubPostImages).where(eq(clubPostImages.postId, one.postId))).toHaveLength(1);
  });

  it("without a Network profile records nothing and says so", async () => {
    const me = await site(false);
    const ideaId = await idea(me.websiteId, { videoUrl: "https://s.test/v.mp4" });
    expect(await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId, userId: me.userId })).toEqual({ ok: false, error: "no_profile" });
    expect(await test.db.select().from(networkShares).where(eq(networkShares.sourceId, ideaId))).toHaveLength(0);
    expect(await networkShareState(me.websiteId, ideaId)).toMatchObject({ profile: null, shared: null });
  });

  it("refuses a video that is not made yet, and another website's video", async () => {
    const me = await site();
    const other = await site();
    const unfinished = await idea(me.websiteId, { status: "making" });
    expect(await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId: unfinished, userId: me.userId })).toEqual({ ok: false, error: "not_ready" });
    const theirs = await idea(other.websiteId, { videoUrl: "https://s.test/v.mp4" });
    expect(await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId: theirs, userId: me.userId })).toEqual({ ok: false, error: "not_found" });
  });

  it("does not let someone outside the workspace post as the profile", async () => {
    const me = await site();
    const stranger = await site(false);
    const ideaId = await idea(me.websiteId, { videoUrl: "https://s.test/v.mp4" });
    const result = await shareIdeaToNetwork({ websiteId: me.websiteId, ideaId, userId: stranger.userId });
    expect(result.ok).toBe(false);
    expect(await test.db.select().from(networkShares).where(eq(networkShares.sourceId, ideaId))).toHaveLength(0);
  });
});

async function suggestion(websiteId: string, values: Partial<typeof socialSuggestions.$inferInsert>) {
  const [row] = await test.db
    .insert(socialSuggestions)
    .values({ websiteId, platform: "facebook", kind: "post", day: "2026-12-22", body: "Our winter cakes are here.", status: "new", ...values })
    .returning({ id: socialSuggestions.id });
  return row.id;
}

describe("suggestionPost", () => {
  it("joins title, text and a link not already in the text; a picture becomes the photo", () => {
    expect(suggestionPost({ title: "Winter", body: "Cakes are here.", link: "https://biz.test/cakes", imageUrl: null, altText: null })).toEqual({
      body: "Winter\n\nCakes are here.\n\nhttps://biz.test/cakes",
      media: { kind: "text" },
    });
    expect(suggestionPost({ title: null, body: "See https://biz.test/cakes", link: "https://biz.test/cakes", imageUrl: "https://s.test/p.jpg", altText: "A cake" })).toEqual({
      body: "See https://biz.test/cakes",
      media: { kind: "photos", urls: ["https://s.test/p.jpg"], alt: "A cake" },
    });
  });
});

describe("shareSuggestionToNetwork", () => {
  it("posts an own post with its picture once, with the drawer's edited text", async () => {
    const me = await site();
    const id = await suggestion(me.websiteId, { imageUrl: "https://s.test/cake.jpg" });
    const first = await shareSuggestionToNetwork({ websiteId: me.websiteId, suggestionId: id, userId: me.userId, body: "Edited: winter cakes." });
    if (!first.ok) throw new Error("not posted");
    const [post] = await test.db.select().from(clubPosts).where(eq(clubPosts.id, first.postId));
    expect(post).toMatchObject({ body: "Edited: winter cakes.", imageUrl: "https://s.test/cake.jpg" });
    expect(await shareSuggestionToNetwork({ websiteId: me.websiteId, suggestionId: id, userId: me.userId })).toEqual({ ok: false, error: "already_shared" });
    expect(await networkShareState(me.websiteId, id, SOCIAL_SOURCE)).toMatchObject({ shared: { postId: first.postId } });
    // The same id as a video is another source: not mixed up.
    expect(await networkShareState(me.websiteId, id)).toMatchObject({ shared: null });
  });

  it("posts a text-only post as text, and never a reply in someone's discussion", async () => {
    const me = await site();
    const text = await shareSuggestionToNetwork({ websiteId: me.websiteId, suggestionId: await suggestion(me.websiteId, { platform: "linkedin" }), userId: me.userId });
    if (!text.ok) throw new Error("not posted");
    const [post] = await test.db.select().from(clubPosts).where(eq(clubPosts.id, text.postId));
    expect(post).toMatchObject({ body: "Our winter cakes are here.", imageUrl: null, videoUrl: null });
    const reply = await suggestion(me.websiteId, { platform: "reddit", kind: "reply", threadUrl: "https://forum.test/t/1" });
    expect(await shareSuggestionToNetwork({ websiteId: me.websiteId, suggestionId: reply, userId: me.userId })).toEqual({ ok: false, error: "not_found" });
  });

  it("refuses a text over the Network's 3,000 characters and records nothing", async () => {
    const me = await site();
    const id = await suggestion(me.websiteId, {});
    expect(await shareSuggestionToNetwork({ websiteId: me.websiteId, suggestionId: id, userId: me.userId, body: "x".repeat(3001) })).toEqual({ ok: false, error: "too_long" });
    expect(await test.db.select().from(networkShares).where(eq(networkShares.sourceId, id))).toHaveLength(0);
  });
});
