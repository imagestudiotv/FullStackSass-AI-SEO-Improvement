/**
 * POV clips too quiet to carry a video on their own sound (measured
 * loudness well under -40 LUFS, where the library's other clips sit between
 * -15 and -38): a video on one of them keeps the library music under the
 * clip even on "original" (lib/video/clip-sound.ts), so it is never close to
 * silent. Ids of AI_POV_LIBRARY (ai-library.ts); kept apart from it so the
 * pages and the editor read this small list, not the whole library.
 */
export const QUIET_POV_CLIPS: ReadonlySet<string> = new Set([
  // -41.3 LUFS
  "2026-12-04-pov-cutout-bunny-slow-turn-b",
  // -46.6 LUFS
  "2026-12-04-pov-cutout-fox-smug-squint",
]);
