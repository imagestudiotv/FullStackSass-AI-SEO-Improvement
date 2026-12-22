import { describe, expect, it, vi } from "vitest";

/**
 * What each platform is sent for slides and videos with Daniel's ticket of
 * 2026-12-12 (lib/social/capabilities.ts): LinkedIn's multi-image post, X's
 * thread of replies, Threads and Bluesky, and a Pin's alt text - and which
 * platforms take slides with the Admin switch on and off. bundle.social and
 * the database are fakes here.
 */

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/social/bundle", () => ({
  BundleError: class BundleError extends Error {},
  createMultiPost: vi.fn(),
  getPost: vi.fn(),
  isBundleConfigured: () => true,
  tiktokPostSettings: vi.fn(async () => null),
  uploadFromUrl: vi.fn(async () => "upl_1"),
  uploadMediaFromUrl: vi.fn(),
}));
vi.mock("./make", () => ({ makeNoMusicVersion: vi.fn(), appUrl: () => "https://app.example" }));
vi.mock("./slideshow", () => ({ makeSlideshowVersion: vi.fn() }));

import { compatibility } from "./destinations";
import { platformData, xPostsCostUsd, xThreadText, type PlatformDataInput } from "./publish";
import { xPostCostUsd } from "./x-spend";

const slides = Array.from({ length: 10 }, (_, index) => `up_${index + 1}`);
const input = (overrides: Partial<PlatformDataInput> = {}): PlatformDataInput => ({
  teamId: "team_1",
  uploadIds: slides,
  caption: "Light sells. See https://example.test/blog #photo #light",
  title: "Three mistakes",
  format: "carousel",
  language: "en",
  board: "Ideas",
  link: null,
  nativeAudio: null,
  ...overrides,
});

describe("which platforms take slides", () => {
  it("with the switch off, as before: no LinkedIn, X or YouTube", () => {
    expect(compatibility({ format: "carousel", duration: null, platforms: ["linkedin", "x", "youtube", "tiktok"], xAvailable: true }).problems).toEqual({
      linkedin: "no_carousel",
      x: "no_carousel",
      youtube: "no_carousel",
    });
  });

  it("with it on: Pinterest, LinkedIn, Threads, X, Bluesky and YouTube, and no longer TikTok (Pinterest: client, 22 Dec 2026)", () => {
    const { problems } = compatibility({ format: "carousel", duration: null, platforms: ["linkedin", "threads", "x", "bluesky", "youtube", "tiktok", "pinterest"], xAvailable: true, formatsV2: true });
    expect(problems).toEqual({ tiktok: "no_carousel" });
  });

  it("holds Bluesky and Threads videos to their lengths", () => {
    expect(compatibility({ format: "reel", duration: 200, platforms: ["bluesky", "threads"], formatsV2: true }).problems).toEqual({ bluesky: "too_long" });
  });
});

describe("slides as each platform is sent them", () => {
  it("LinkedIn: one post with up to 10 pictures, public", async () => {
    expect(await platformData("linkedin", input({ uploadIds: [...slides, "up_11"] }))).toEqual({
      text: "Light sells. See https://example.test/blog #photo #light",
      uploadIds: slides,
      privacy: "PUBLIC",
    });
  });

  it("X: 4 pictures, the rest as numbered replies of 4, without links", async () => {
    expect(await platformData("x", input())).toEqual({
      text: "Light sells. See #photo #light",
      uploadIds: ["up_1", "up_2", "up_3", "up_4"],
      thread: [
        { text: "2/3", uploadIds: ["up_5", "up_6", "up_7", "up_8"] },
        { text: "3/3", uploadIds: ["up_9", "up_10"] },
      ],
    });
    expect(await platformData("x", input({ uploadIds: slides.slice(0, 3) }))).toEqual({ text: "Light sells. See #photo #light", uploadIds: ["up_1", "up_2", "up_3"] });
  });

  it("X: the reservation counts the post and each reply", () => {
    const text = "Light sells. See #photo #light";
    expect(xPostsCostUsd(text, "carousel", 10)).toBeCloseTo(xPostCostUsd(text) + xPostCostUsd(xThreadText(2, 3)) + xPostCostUsd(xThreadText(3, 3)), 10);
    expect(xPostsCostUsd(text, "reel", 1)).toBe(xPostCostUsd(text));
  });

  it("Threads: up to 10 pictures, 500 characters", async () => {
    const data = await platformData("threads", input({ uploadIds: [...slides, "up_11", "up_12"], caption: "word ".repeat(200) }));
    expect(data.uploadIds).toEqual(slides);
    expect([...String(data.text)].length).toBeLessThanOrEqual(500);
  });

  it("Bluesky: the first 4 pictures, 300 characters", async () => {
    const data = await platformData("bluesky", input({ caption: "word ".repeat(100) }));
    expect(data.uploadIds).toEqual(["up_1", "up_2", "up_3", "up_4"]);
    expect([...String(data.text)].length).toBeLessThanOrEqual(300);
    expect(data).not.toHaveProperty("videoAlt");
  });
});

describe("videos to the new platforms", () => {
  it("Bluesky gets one video with its alt text; Threads one video", async () => {
    expect(await platformData("bluesky", input({ format: "reel", uploadIds: ["up_video"], altText: "A bright kitchen" }))).toEqual({
      text: "Light sells. See https://example.test/blog #photo #light",
      uploadIds: ["up_video"],
      videoAlt: "A bright kitchen",
    });
    expect(await platformData("threads", input({ format: "reel", uploadIds: ["up_video"] }))).toEqual({
      text: "Light sells. See https://example.test/blog #photo #light",
      uploadIds: ["up_video"],
    });
  });
});

describe("a Pin's alt text", () => {
  it("goes with the Pin when given, capped at 500, and not at all otherwise", async () => {
    const pin = (altText?: string | null) => platformData("pinterest", input({ format: "reel", uploadIds: ["up_video"], altText }));
    expect(await pin("A bright kitchen")).toMatchObject({ boardName: "Ideas", altText: "A bright kitchen" });
    expect(String((await pin("é".repeat(700))).altText)).toHaveLength(500);
    expect(await pin(null)).not.toHaveProperty("altText");
    expect(await pin()).not.toHaveProperty("altText");
  });
});
