import { describe, expect, it } from "vitest";

import { checkPostContent, cleanPostImages, firstPhoto, isVideoItem, NETWORK_POST_MAX_IMAGES, NETWORK_POST_MAX_VIDEOS, type PostImage } from "./post-rules";

/**
 * Photos and videos in the same post (Daniel, 22 Dec 2026): the content
 * rules. Made-up addresses only.
 */

const PROFILE = "00000000-0000-4000-8000-000000000001";
const photo = (n: number): PostImage => ({ url: `https://cdn.example.test/network/posts/${PROFILE}/p${n}.webp`, thumbUrl: `https://cdn.example.test/network/posts/${PROFILE}/p${n}-thumb.webp`, width: 1600, height: 1200, alt: null });
const videoUrl = (n: number) => `https://store.example.test/storage/v1/object/public/video-files/network-${PROFILE}/media/1766400000000-clip${n}-p1080x1920.mp4`;
const video = (n: number) => ({ url: videoUrl(n), thumbUrl: "https://elsewhere.example.test/fake.jpg", width: 5, height: 5, alt: "A clip", kind: "video" as const });

describe("photos and videos in the same post", () => {
  it("keeps the order chosen and reads a video's still and size from its own address", () => {
    const list = cleanPostImages([photo(1), video(1), photo(2)]);
    expect(list?.map((item) => (isVideoItem(item) ? "video" : "photo"))).toEqual(["photo", "video", "photo"]);
    // Never the browser's still or size.
    expect(list?.[1]).toEqual({ url: videoUrl(1), thumbUrl: videoUrl(1).replace(/\.mp4$/, ".jpg"), width: 1080, height: 1920, alt: "A clip", kind: "video" });
  });

  it(`takes up to ${NETWORK_POST_MAX_IMAGES} items with at most ${NETWORK_POST_MAX_VIDEOS} videos`, () => {
    const full = [video(1), video(2), ...Array.from({ length: NETWORK_POST_MAX_IMAGES - 2 }, (_, n) => photo(n))];
    expect(cleanPostImages(full)).toHaveLength(NETWORK_POST_MAX_IMAGES);
    expect(cleanPostImages([...full, photo(99)])).toBeNull();
    expect(cleanPostImages([video(1), video(2), video(3)])).toBeNull();
    expect(checkPostContent({ body: "", images: [video(1), video(2), video(3)] })).toEqual({ ok: false, error: "media" });
  });

  it("refuses a video item that is not a video file, and an unknown kind", () => {
    expect(cleanPostImages([{ ...video(1), url: "https://cdn.example.test/a.webp" }])).toBeNull();
    expect(cleanPostImages([{ ...photo(1), kind: "gif" }])).toBeNull();
    // A video item without a still in its name has none.
    expect(cleanPostImages([{ ...video(1), url: "https://store.example.test/video-files/clip.webm" }])?.[0]).toMatchObject({ thumbUrl: null, width: null, height: null, kind: "video" });
  });

  it("publishes a mix with the first photo as the post's picture, and a list of videos alone without one", () => {
    const mixed = checkPostContent({ body: "", images: [video(1), photo(1), photo(2)] });
    expect(mixed.ok && mixed.content.imageUrl).toBe(photo(1).url);
    expect(mixed.ok && mixed.content.images).toHaveLength(3);
    const videos = checkPostContent({ body: "", images: [video(1), video(2)] });
    expect(videos.ok && videos.content.imageUrl).toBeNull();
    expect(videos.ok && videos.content.images.length).toBe(2);
  });

  it("keeps the Video format's one video on its own, and a background post without media", () => {
    expect(checkPostContent({ body: "Hi", images: [photo(1)], videoUrl: videoUrl(1) })).toEqual({ ok: false, error: "media" });
    expect(checkPostContent({ body: "Hi", images: [video(1)], videoUrl: videoUrl(2) })).toEqual({ ok: false, error: "media" });
    expect(checkPostContent({ body: "Hi", background: "bg1", images: [video(1)] })).toEqual({ ok: false, error: "media" });
    const alone = checkPostContent({ body: "", videoUrl: videoUrl(1) });
    expect(alone.ok && alone.content.videoUrl).toBe(videoUrl(1));
  });

  it("reads the posts from before 22 Dec 2026 as they were", () => {
    const old = checkPostContent({ body: "", imageUrl: photo(1).url });
    expect(old.ok && old.content.images).toEqual([{ url: photo(1).url, thumbUrl: null, width: null, height: null, alt: null }]);
    expect(cleanPostImages([photo(1), photo(2)])?.every((item) => !isVideoItem(item) && !("kind" in item))).toBe(true);
    expect(firstPhoto([video(1), photo(3)])?.url).toBe(photo(3).url);
    expect(firstPhoto([video(1)])).toBeNull();
  });
});
