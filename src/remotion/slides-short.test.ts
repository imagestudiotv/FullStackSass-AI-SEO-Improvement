import { describe, expect, it } from "vitest";

import { musicVolume, SLIDES_SHORT, slideOpacity, slidesShortTimeline } from "./slides-short";

/**
 * The slideshow Short's timeline (src/remotion/SlidesShort.tsx): 3 seconds a
 * slide, each next one fading in over the last half-second of the one
 * before, the music faded in and out, at 1080x1920.
 */

describe("the slideshow Short", () => {
  it("is a 9:16 Short at 30 frames a second", () => {
    expect(SLIDES_SHORT).toEqual({ width: 1080, height: 1920, fps: 30 });
  });

  it("shows each slide 3 seconds, overlapping the next by half a second", () => {
    expect(slidesShortTimeline(3)).toEqual({
      spans: [
        { from: 0, frames: 90 },
        { from: 75, frames: 90 },
        { from: 150, frames: 90 },
      ],
      durationInFrames: 240,
    });
    expect(slidesShortTimeline(1).durationInFrames).toBe(90);
    // Never a composition of no frames.
    expect(slidesShortTimeline(0).durationInFrames).toBe(1);
  });

  it("cross-fades each next slide in over the overlap; the first is there at once", () => {
    expect(slideOpacity(0, 0)).toBe(1);
    expect(slideOpacity(1, 0)).toBe(0);
    expect(slideOpacity(1, 7.5)).toBeCloseTo(0.5, 5);
    expect(slideOpacity(1, 15)).toBe(1);
    expect(slideOpacity(2, 60)).toBe(1);
  });

  it("fades the music in and out at its set level", () => {
    expect(musicVolume(0.3, 0, 240)).toBe(0);
    expect(musicVolume(0.3, 15, 240)).toBeCloseTo(0.3, 5);
    expect(musicVolume(0.3, 120, 240)).toBeCloseTo(0.3, 5);
    expect(musicVolume(0.3, 225, 240)).toBeCloseTo(0.15, 5);
    expect(musicVolume(0.3, 240, 240)).toBe(0);
  });
});
