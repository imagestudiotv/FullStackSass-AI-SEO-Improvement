import { SLIDESHOW, slideshowTiming } from "../lib/social/capabilities";

/**
 * The slideshow Short's timeline (Daniel, 2026-12-12: slides to YouTube as
 * a slideshow video), kept apart from the component so it can be tested
 * without a browser: each slide SLIDESHOW.secondsPerSlide, the next one
 * fading in over the last SLIDESHOW.fadeSeconds of it, the music faded in
 * and out over the whole length.
 */

export type SlidesShortProps = {
  /** The carousel's slides (PNG addresses), in order. */
  slides: string[];
  /** The post's track and its volume, or none. */
  music: { url: string; volume: number } | null;
};

export const SLIDES_SHORT = { width: SLIDESHOW.width, height: SLIDESHOW.height, fps: SLIDESHOW.fps } as const;

/** Music fades: in over half a second, out over the last second. */
const MUSIC_FADE_IN_FRAMES = Math.round(0.5 * SLIDESHOW.fps);
const MUSIC_FADE_OUT_FRAMES = SLIDESHOW.fps;

export type SlideSpan = { from: number; frames: number };

/** Each slide's first frame and how many frames it is on screen; and the whole length. */
export function slidesShortTimeline(count: number, fps: number = SLIDESHOW.fps): { spans: SlideSpan[]; durationInFrames: number } {
  const { starts, totalSeconds } = slideshowTiming(count);
  const frames = Math.round(SLIDESHOW.secondsPerSlide * fps);
  return {
    spans: starts.map((start) => ({ from: Math.round(start * fps), frames })),
    // At least one frame: Remotion refuses a composition of none.
    durationInFrames: Math.max(1, Math.round(totalSeconds * fps)),
  };
}

/** A slide's opacity at a frame of its own: the first is there at once, each next fades in over the fade (a cross-fade, drawn on top of the last). */
export function slideOpacity(index: number, localFrame: number, fps: number = SLIDESHOW.fps): number {
  if (index === 0) return 1;
  const fade = Math.max(1, Math.round(SLIDESHOW.fadeSeconds * fps));
  return Math.min(1, Math.max(0, localFrame / fade));
}

/** The music's volume at a frame: its set level, faded in at the start and out at the end. */
export function musicVolume(volume: number, frame: number, durationInFrames: number): number {
  const fadeIn = Math.min(1, Math.max(0, frame / MUSIC_FADE_IN_FRAMES));
  const fadeOut = Math.min(1, Math.max(0, (durationInFrames - frame) / MUSIC_FADE_OUT_FRAMES));
  return volume * Math.min(fadeIn, fadeOut);
}
