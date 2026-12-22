import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A video's cover sent with the post (client, 2026-12-02: "Our videos are not
 * having the text as preview how reference is having"): the stored still,
 * its opening text drawn, as each platform takes it (bundle.social's
 * platform parameters). bundle.social and the database are fakes here.
 */

const bundle = vi.hoisted(() => ({
  uploadMediaFromUrl: vi.fn(async (_teamId: string, url: string) => ({ id: "upl_1", url: `https://private-storage.bundle.social/team/${url.split("/").pop()}` })),
  tiktokPostSettings: vi.fn(async () => ({ privacyLevelOptions: ["PUBLIC_TO_EVERYONE"], commentDisabled: false, duetDisabled: false, stitchDisabled: false })),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/social/bundle", () => ({
  BundleError: class BundleError extends Error {},
  createMultiPost: vi.fn(),
  getPost: vi.fn(),
  isBundleConfigured: () => true,
  tiktokPostSettings: bundle.tiktokPostSettings,
  uploadFromUrl: vi.fn(async () => "upl_1"),
  uploadMediaFromUrl: bundle.uploadMediaFromUrl,
}));
vi.mock("./make", () => ({ makeNoMusicVersion: vi.fn() }));

import { platformData, videoCover, type PlatformDataInput } from "./publish";

const COVER_URL = "https://files.example/video-files/site/covers/idea-1.jpg";
const cover = { url: COVER_URL, hosted: "https://private-storage.bundle.social/team/idea-1.jpg" };

const input = (overrides: Partial<PlatformDataInput> = {}): PlatformDataInput => ({
  teamId: "team_1",
  uploadIds: ["upl_video"],
  caption: "A caption",
  title: "A title",
  format: "reel",
  language: "en",
  board: "Ideas",
  link: null,
  nativeAudio: null,
  cover,
  ...overrides,
});

beforeEach(() => {
  bundle.uploadMediaFromUrl.mockClear();
});

describe("the cover sent with a video", () => {
  it("goes as the picture to Instagram, Facebook and Pinterest, and to LinkedIn as the uploaded file when there is one", async () => {
    for (const platform of ["instagram", "facebook", "pinterest"] as const) {
      expect(await platformData(platform, input()), platform).toMatchObject({ thumbnail: COVER_URL });
    }
    expect(await platformData("linkedin", input())).toMatchObject({ thumbnail: cover.hosted });
    expect(await platformData("linkedin", input({ cover: { url: COVER_URL, hosted: null } }))).toMatchObject({ thumbnail: COVER_URL });
  });

  it("goes to TikTok only as the file uploaded to bundle.social (any other address is refused)", async () => {
    expect(await platformData("tiktok", input())).toMatchObject({ type: "VIDEO", thumbnail: cover.hosted });
    expect(await platformData("tiktok", input({ cover: { url: COVER_URL, hosted: null } }))).not.toHaveProperty("thumbnail");
  });

  it("never goes to YouTube Shorts or X, which take none", async () => {
    expect(await platformData("youtube", input())).not.toHaveProperty("thumbnail");
    expect(await platformData("x", input())).not.toHaveProperty("thumbnail");
  });

  it("never goes with a carousel or a Story, nor without a cover", async () => {
    for (const platform of ["instagram", "facebook", "tiktok", "pinterest", "linkedin"] as const) {
      expect(await platformData(platform, input({ format: "carousel" })), platform).not.toHaveProperty("thumbnail");
      expect(await platformData(platform, input({ cover: null })), platform).not.toHaveProperty("thumbnail");
    }
    expect(await platformData("instagram", input({ format: "story" }))).not.toHaveProperty("thumbnail");
    expect(await platformData("tiktok", input({ format: "carousel" }))).toMatchObject({ type: "IMAGE", photoCoverIndex: 0 });
  });

  it("is the stored still, uploaded to bundle.social only when TikTok or LinkedIn is among the platforms", async () => {
    const row = { id: "idea-1", coverUrl: COVER_URL };
    expect(await videoCover("team_1", row, "reel", [{ platform: "instagram" }])).toEqual({ url: COVER_URL, hosted: null });
    expect(bundle.uploadMediaFromUrl).not.toHaveBeenCalled();
    expect(await videoCover("team_1", row, "reel", [{ platform: "instagram" }, { platform: "tiktok" }])).toEqual(cover);
    expect(bundle.uploadMediaFromUrl).toHaveBeenCalledWith("team_1", COVER_URL);
    expect(await videoCover("team_1", row, "reel", [{ platform: "linkedin" }])).toEqual(cover);
  });

  it("is none for a carousel or a video made before covers, and a failed upload only costs TikTok its cover", async () => {
    expect(await videoCover("team_1", { id: "idea-1", coverUrl: COVER_URL }, "carousel", [{ platform: "tiktok" }])).toBeNull();
    expect(await videoCover("team_1", { id: "idea-1", coverUrl: null }, "reel", [{ platform: "tiktok" }])).toBeNull();
    bundle.uploadMediaFromUrl.mockRejectedValueOnce(new Error("429"));
    expect(await videoCover("team_1", { id: "idea-1", coverUrl: COVER_URL }, "reel", [{ platform: "tiktok" }])).toEqual({ url: COVER_URL, hosted: null });
  });
});

describe("slides on Pinterest (social_formats_v2, client 22 Dec 2026)", () => {
  it("go as one carousel Pin of the first 5 slides, to the board, with no cover", async () => {
    const slides = ["u1", "u2", "u3", "u4", "u5", "u6", "u7"];
    const data = await platformData("pinterest", input({ format: "carousel", uploadIds: slides, link: "https://shop.example/blog/a" }));
    expect(data).toMatchObject({ boardName: "Ideas", uploadIds: ["u1", "u2", "u3", "u4", "u5"], link: "https://shop.example/blog/a" });
    expect(data).not.toHaveProperty("thumbnail");
  });

  it("leave a video Pin as it was", async () => {
    expect(await platformData("pinterest", input())).toMatchObject({ uploadIds: ["upl_video"], thumbnail: COVER_URL });
  });
});
