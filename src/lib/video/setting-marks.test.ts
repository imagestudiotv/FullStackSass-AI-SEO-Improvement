import { describe, expect, it } from "vitest";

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
