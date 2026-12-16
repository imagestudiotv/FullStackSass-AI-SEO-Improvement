import { describe, expect, it } from "vitest";

import { captionFor, captionLength } from "./destinations";
import { isVideoPlatform } from "./formats";
import { chosenFor, readPlatformMarks, storePlatformMarks } from "./setting-marks";

/** The networks ticked for slides and the board typed by hand, kept beside the platforms (no new column). */
describe("the marks kept with the platforms", () => {
  const all = { platforms: ["instagram", "youtube"] as const, slidePlatforms: ["threads", "youtube"] as const, pinBoard: "Social: Ideas" };
  const stored = storePlatformMarks({ platforms: [...all.platforms], slidePlatforms: [...all.slidePlatforms], pinBoard: all.pinBoard });

  it("come back as they were, and a reader that does not know them sees the platforms only", () => {
    expect(readPlatformMarks(stored)).toEqual(all);
    expect(stored.filter(isVideoPlatform)).toEqual(["instagram", "youtube"]);
  });

  it("are empty for every website saved before, and anything malformed is dropped", () => {
    expect(readPlatformMarks(["instagram", "tiktok", "youtube", "facebook"])).toEqual({ platforms: ["instagram", "tiktok", "youtube", "facebook"], slidePlatforms: [], pinBoard: null });
    expect(readPlatformMarks(["slides:tiktok", "slides:instagram", "slides:nowhere", "pin_board:  "])).toEqual({ platforms: [], slidePlatforms: [], pinBoard: null });
    expect(readPlatformMarks([`pin_board:${"x".repeat(80)}`]).pinBoard).toHaveLength(50);
  });
});

describe("where a post goes by itself", () => {
  const settings = { platforms: ["instagram", "tiktok", "youtube", "linkedin"] as never[], slidePlatforms: ["bluesky"] as never[] };
  it("a video: the networks ticked for videos", () => {
    expect(chosenFor("reel", settings, true)).toEqual(settings.platforms);
  });
  it("slides: Instagram and Facebook as ticked, the newer networks only when ticked for slides, never TikTok", () => {
    expect(chosenFor("carousel", settings, true)).toEqual(["instagram", "bluesky"]);
    expect(chosenFor("carousel", settings, false)).toEqual(settings.platforms);
  });
});

describe("a caption's length as its network counts it", () => {
  it.each([
    // X: an emoji is 2 however it is put together, a Chinese character 2 (docs.x.com, counting characters).
    ["x", "ok", 2],
    ["x", "é ©", 3],
    ["x", "❤️", 2],
    ["x", "👨‍👩‍👧‍👦", 2],
    ["x", "🙋🏽", 2],
    ["x", "🇮🇪", 2],
    ["x", "1️⃣", 2],
    ["x", "写真", 4],
    // Threads: an emoji by its UTF-8 bytes, anything else 1 (developers.facebook.com, Threads posts).
    ["threads", "é 写", 3],
    ["threads", "😀", 4],
    ["threads", "👨‍👩‍👧‍👦", 25],
    // Bluesky: bundle.social checks 300 UTF-16 units (bundle.social/tools/bluesky-character-counter).
    ["bluesky", "😀", 2],
    ["bluesky", "é", 1],
    // The others: characters, as before.
    ["linkedin", "😀é", 2],
    ["instagram", "😀é", 2],
  ] as const)("%s: %s is %i", (platform, text, length) => {
    expect(captionLength(platform, text)).toBe(length);
  });

  it("cuts nothing that fits", () => {
    const emoji = "👨‍👩‍👧‍👦".repeat(140);
    expect(captionFor("x", emoji)).toBe(emoji);
    expect(captionFor("instagram", "😀".repeat(1500))).toBe("😀".repeat(1500));
  });
});
