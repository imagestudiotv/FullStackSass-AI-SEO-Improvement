import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubPosts, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Daniel's 16 Dec 2026 Network ticket, the server side: the middle size of a
 * post photo, the name that says a video has a still, and the files of a
 * deleted post. The database is the migrations' own, the storage a list of
 * the files in it.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown, files: new Set<string>() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    storage: {
      getBucket: async () => ({ data: {} }),
      from: (bucket: string) => ({
        remove: async (paths: string[]) => {
          for (const path of paths) state.files.delete(`${bucket}/${path}`);
          return { data: [], error: null };
        },
        createSignedUploadUrl: async (path: string) => ({ data: { signedUrl: `put:${path}` }, error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://s.test/storage/v1/object/public/${bucket}/${path}` } }),
      }),
    },
  }),
}));

import { signedPostVideo } from "@/lib/video/storage";

import { createPost, deletePost, getPost, updatePost } from "./feed";
import { publishFeedPostAction, updateFeedPostAction } from "./feed-actions";
import { videoFolder } from "./post-files";
import { encodePostImage } from "./post-images";
import { photoSizes } from "./post-rules";
import { cleanVideoSize, videoStill } from "./post-video";
import { ensureClubProfileForWebsite } from "./profiles";

let test: TestDb;
const tag = () => randomUUID().slice(0, 8);
const PUBLIC = "https://s.test/storage/v1/object/public/";

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-for-club");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://s.test");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-role-placeholder");
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => state.files.clear());

async function member_() {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `biz-${tag()}.com`;
  const [site] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://${domain}`, domain, brandName: `Brand ${tag()}`, description: "We make things for people.", industry: "Photography", country: "Italy", status: "ready" })
    .returning({ id: websites.id });
  const profile = await ensureClubProfileForWebsite(site.id, "sync");
  return { userId, profileId: profile!.id };
}
type Member = Awaited<ReturnType<typeof member_>>;

let names = 1_765_000_000_000;
/** A stored post photo with its middle copy and its thumbnail. */
function photo(who: Member) {
  const base = `network/posts/${who.profileId}/${names++}-abc123`;
  for (const end of ["-v1080.webp", "-w1080.webp", "-thumb.webp"]) state.files.add(`article-images/${base}${end}`);
  return { url: `${PUBLIC}article-images/${base}-v1080.webp`, thumbUrl: `${PUBLIC}article-images/${base}-thumb.webp`, width: 1600, height: 1200, alt: null };
}
/** A stored post video with its still. */
function video(who: Member) {
  const base = `${videoFolder(who.profileId)}/media/${names++}-abcd1234-p1080x1920`;
  for (const end of [".mp4", ".jpg"]) state.files.add(`video-files/${base}${end}`);
  return `${PUBLIC}video-files/${base}.mp4`;
}
async function publish(who: Member, content: Partial<Parameters<typeof createPost>[0]>) {
  const post = await createPost({ userId: who.userId, profileId: who.profileId, body: "Hello", ...content });
  if (!post.ok) throw new Error(post.error);
  return post.id;
}

describe("a video's chosen cover (19 Dec 2026)", () => {
  it("is kept with the video, changed, taken back, and goes with the post", async () => {
    const me = await member_();
    const [cover, next] = [photo(me), photo(me)];
    const clip = { videoUrl: video(me), videoName: "tour.mp4" };
    const id = await publish(me, { ...clip, videoCoverUrl: cover.url });
    const shown = async () => (await getPost(id))?.videoCoverUrl ?? null;
    expect(await shown()).toBe(cover.url);
    const edit = (change: object) => updatePost({ userId: me.userId, postId: id, body: "Hello", ...clip, ...change });
    // A screen from before the cover existed does not say anything about it.
    expect(await edit({})).toEqual({ ok: true });
    expect(await shown()).toBe(cover.url);
    await edit({ videoCoverUrl: null });
    expect(await shown()).toBeNull();
    await edit({ videoCoverUrl: next.url });
    expect(await shown()).toBe(next.url);
    await deletePost(me.userId, id);
    const left = [...state.files].filter((file) => !file.includes("-thumb"));
    expect(left.every((file) => cover.url.includes(file.replace(/-[vw]1080.webp$/, "")))).toBe(true);
    expect(left).toHaveLength(2);
  });

  it("must be a picture uploaded for one of the member's own profiles", async () => {
    const [me, other] = [await member_(), await member_()];
    state.session = { user: { id: me.userId } };
    const clip = { mode: "normal" as const, body: "Hello", videoUrl: video(me), videoName: "tour.mp4", asProfileId: me.profileId };
    const theirs = photo(other).url;
    for (const videoCoverUrl of [theirs, "https://elsewhere.test/cover.webp"]) expect(await publishFeedPostAction({ ...clip, videoCoverUrl })).toEqual({ ok: false, error: "media" });
    const mine = photo(me).url;
    const post = await publishFeedPostAction({ ...clip, videoCoverUrl: mine });
    if (!post.ok) throw new Error(post.error);
    expect((await getPost(post.id))?.videoCoverUrl).toBe(mine);
    expect(await updateFeedPostAction(post.id, { ...clip, videoCoverUrl: theirs })).toEqual({ ok: false, error: "media" });
    expect((await getPost(post.id))?.videoCoverUrl).toBe(mine);
  });
});

describe("a deleted post's files", () => {
  it("go with it: every photo in its three sizes, the video and its still", async () => {
    const me = await member_();
    const kept = photo(me);
    const photos = [photo(me), photo(me)];
    const withPhotos = await publish(me, { imageUrl: photos[0].url, images: photos });
    const withVideo = await publish(me, { videoUrl: video(me), videoName: "tour.mp4" });
    expect(state.files.size).toBe(11);
    expect(await deletePost(me.userId, withPhotos)).toBe(true);
    expect(await deletePost(me.userId, withVideo)).toBe(true);
    expect(state.files.size).toBe(3);
    expect(state.files.has(kept.url.replace(PUBLIC, ""))).toBe(true);
  });

  it("stay when somebody reported the post or an administrator removed it (evidence)", async () => {
    const me = await member_();
    for (const mark of [{ reportedAt: new Date() }, { removedAt: new Date() }]) {
      state.files.clear();
      const one = photo(me);
      const id = await publish(me, { imageUrl: one.url, images: [one] });
      await test.db.update(clubPosts).set(mark).where(eq(clubPosts.id, id));
      expect(await deletePost(me.userId, id)).toBe(true);
      expect(state.files.size).toBe(3);
    }
  });

  it("stay while another post shows them, and go with the last one", async () => {
    const me = await member_();
    const [shared, alone] = [photo(me), photo(me)];
    const first = await publish(me, { imageUrl: shared.url, images: [shared, alone] });
    const second = await publish(me, { imageUrl: shared.url, images: [shared] });
    await deletePost(me.userId, first);
    expect(state.files.size).toBe(3);
    expect(state.files.has(shared.url.replace(PUBLIC, ""))).toBe(true);
    await deletePost(me.userId, second);
    expect(state.files.size).toBe(0);
  });

  it("are only this profile's own uploads, and only for someone who may delete the post", async () => {
    const [me, other] = [await member_(), await member_()];
    const theirs = photo(other);
    const id = await publish(me, { imageUrl: theirs.url, images: [theirs] });
    expect(await deletePost(other.userId, id)).toBe(false);
    expect(await deletePost(me.userId, id)).toBe(true);
    expect(state.files.size).toBe(3);
  });
});

describe("a post photo's sizes", () => {
  const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#4470ff" } }).png().toBuffer();

  it("has a 1080 px copy when it is larger, none when it is not", async () => {
    const tall = await encodePostImage(await picture(1500, 2400));
    expect([tall.width, tall.height]).toEqual([1000, 1600]);
    expect(await sharp(tall.middle!).metadata()).toMatchObject({ width: 675, height: 1080, format: "webp" });
    expect((await encodePostImage(await picture(900, 700))).middle).toBeNull();
  });

  it("tells the browser how wide a photo is drawn: a tall one narrower than a wide one", () => {
    expect(photoSizes("single", 0, 16 / 9)).toContain("(max-width: 1699px) 660px");
    expect(photoSizes("single", 0, 9 / 16)).toContain("(max-width: 1699px) 383px");
    expect(photoSizes("trio", 0, 1)).not.toBe(photoSizes("trio", 1, 1));
  });
});

describe("a post video's still", () => {
  it("is told from the name of the address it was signed for", async () => {
    const folder = videoFolder(randomUUID());
    const size = cleanVideoSize({ width: 1080, height: 1920.4 });
    const upload = await signedPostVideo(folder, "video/mp4", size);
    expect(videoStill(upload.publicUrl)).toEqual({ url: `${PUBLIC}video-files/${upload.stillUrl!.replace("put:", "")}`, width: 1080, height: 1920 });
    const plain = await signedPostVideo(folder, "video/quicktime", null);
    expect(plain.stillUrl).toBeNull();
    expect(plain.publicUrl).toMatch(/\.mov$/);
    expect(videoStill(plain.publicUrl)).toBeNull();
  });

  it("is never read from another address, nor a size that is not one", () => {
    expect(videoStill("https://elsewhere.example/1765000000000-abcd1234-p1080x1920.mp4")).toBeNull();
    expect(videoStill(null)).toBeNull();
    for (const size of [null, {}, { width: "x", height: 4 }, { width: 0, height: 100 }, { width: 99999, height: 100 }]) expect(cleanVideoSize(size)).toBeNull();
  });
});
