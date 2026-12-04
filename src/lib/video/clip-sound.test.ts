import { describe, expect, it } from "vitest";

import { aiClipKind, clipAudible, clipSoundOf, musicPlays, musicVolume } from "./clip-sound";
import type { ShotPlan } from "./formats";
import { MUSIC_VOLUME } from "./music";
import { mergeProduction, productionOf } from "./strategy/production";

/**
 * The sound of a video on an AI clip (client, 2026-12-03: "Original audio for
 * created ai clips is so good ... Can we use the original audio, but with all
 * those settings optional for a different audio").
 */

const POV = { povClip: { id: "2026-12-03-pov-alpaca-unimpressed" } } as unknown as ShotPlan;
const QUIET_POV = { povClip: { id: "2026-12-04-pov-cutout-fox-smug-squint" } } as unknown as ShotPlan;
const AI_HOOK = { hookClip: { type: "anticipation", pick: { provider: "ai", id: "2026-12-03-bottle-flip-lands" } } } as unknown as ShotPlan;
const PIXABAY_HOOK = { hookClip: { type: "anticipation", pick: { provider: "pixabay", id: "123" } } } as unknown as ShotPlan;
const idea = (plan: ShotPlan | null, production: object | null = {}, musicTrack: string | null = null) => ({ plan, production, musicTrack });

describe("a video's AI clip", () => {
  it("is a POV clip, or a hook opening on one of RepGet's AI clips - never a Pixabay one", () => {
    expect(aiClipKind(POV)).toBe("pov");
    expect(aiClipKind(QUIET_POV)).toBe("quiet-pov");
    expect(aiClipKind(AI_HOOK)).toBe("hook");
    expect(aiClipKind(PIXABAY_HOOK)).toBeNull();
    expect(aiClipKind({ hookClip: { type: "danger" } } as unknown as ShotPlan)).toBeNull();
    expect(aiClipKind(null)).toBeNull();
  });
});

describe("the clip sound a video has", () => {
  it("is its own choice, else the website's, else the clip's original sound", () => {
    expect(clipSoundOf(idea(POV, { clipSound: "both" }), "music")).toBe("both");
    expect(clipSoundOf(idea(POV), "music")).toBe("music");
    expect(clipSoundOf(idea(AI_HOOK))).toBe("original");
    expect(clipSoundOf(idea(POV, { clipSound: "loud" }))).toBe("original");
  });

  it("is nothing without an AI clip: a Pixabay clip stays muted", () => {
    expect(clipSoundOf(idea(PIXABAY_HOOK, { clipSound: "original" }))).toBeNull();
    expect(clipSoundOf(idea({ scenes: [] } as unknown as ShotPlan))).toBeNull();
  });

  it("keeps an older video's music: a library track already set before it had a choice", () => {
    expect(clipSoundOf(idea(POV, {}, "feeling-happy"))).toBe("music");
    expect(clipSoundOf(idea(POV, null, "none"))).toBe("original");
  });
});

describe("the library music", () => {
  it("never plays under a POV clip on its own sound alone; a hook video keeps it after the opening", () => {
    expect(musicPlays("pov", "original")).toBe(false);
    expect(musicPlays("pov", "both")).toBe(true);
    expect(musicPlays("pov", "music")).toBe(true);
    expect(musicPlays("hook", "original")).toBe(true);
    expect(musicPlays(aiClipKind(QUIET_POV), "original")).toBe(true);
    expect(clipSoundOf(idea(QUIET_POV))).toBe("original");
    expect(musicPlays(null, null)).toBe(true);
  });

  it("is quieter under the clip's sound than alone, quietest under the voice", () => {
    expect(musicVolume(false, "both")).toBe(MUSIC_VOLUME.underClip);
    expect(musicVolume(false, "music")).toBe(MUSIC_VOLUME.alone);
    expect(musicVolume(true, "both")).toBe(MUSIC_VOLUME.underVoice);
    expect(MUSIC_VOLUME.underClip).toBeLessThan(MUSIC_VOLUME.alone);
  });

  it("leaves the clip heard on original and both only", () => {
    expect([clipAudible("original"), clipAudible("both"), clipAudible("music"), clipAudible(null), clipAudible(undefined)]).toEqual([true, true, false, false, false]);
  });
});

describe("a video's own choice", () => {
  const defaults = { narration: "natural", captionStyle: "bold", musicDirection: "auto", duration: "30-45", showHook: true, includeCta: true, defaultCta: null } as const;

  it("is read from the stored choices, only when it is one", () => {
    const row = { voice: null, musicTrack: null, format: "reel" };
    expect(productionOf({ ...row, production: { clipSound: "both" } }, defaults).clipSound).toBe("both");
    expect(productionOf({ ...row, production: { clipSound: "loud" } }, defaults)).not.toHaveProperty("clipSound");
  });

  it("is edited to another sound, or back to the website's (null); anything else is refused", () => {
    const current = productionOf({ voice: null, musicTrack: null, format: "reel", production: {} }, defaults);
    expect(mergeProduction(current, { clipSound: "music" })?.clipSound).toBe("music");
    expect(mergeProduction({ ...current, clipSound: "music" }, { clipSound: null })).not.toHaveProperty("clipSound");
    expect(mergeProduction(current, { clipSound: "loud" })).toBeNull();
  });
});
