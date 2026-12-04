import { CLIP_SOUNDS, type ClipSound, type ShotPlan } from "./formats";
import { QUIET_POV_CLIPS } from "./footage/quiet-clips";
import { MUSIC_VOLUME, musicTrack } from "./music";

/**
 * The sound of a video built on one of RepGet's AI clips (client,
 * 2026-12-03: "Original audio for created ai clips is so good, but for
 * output we use the same low quality output audio. Can we use the original
 * audio, but with all those settings optional for a different audio").
 *
 * Every AI clip (footage/ai-library.ts) is made with its own sound - the
 * chewing alpaca, the clack of the blocks. Which of it a video keeps:
 *
 *  - "original" (the default): a POV clip video plays its clip's sound and no
 *    library music; a video opening on an AI hook clip plays the clip's sound
 *    while it is full screen (the opening and the payoff), the music only
 *    after the opening;
 *  - "music": as before - every clip muted, the library music throughout;
 *  - "both": the clip's sound, with the music quieter under it.
 *
 * The website chooses for all its videos (Videos -> Settings), each video in
 * its editor (ProductionChoices.clipSound). A Pixabay clip stays muted: its
 * sound is often missing or poor. Pure: the server, the page and the editor
 * share it.
 */

/** "quiet-pov": a POV clip too quiet to carry the video alone (footage/quiet-clips.ts). */
export type AiClipKind = "pov" | "quiet-pov" | "hook";

export const DEFAULT_CLIP_SOUND: ClipSound = "original";

export function isClipSound(value: unknown): value is ClipSound {
  return typeof value === "string" && (CLIP_SOUNDS as readonly string[]).includes(value);
}

/** Whether a plan is built on an AI clip: a POV clip video, or a hook opening on one of RepGet's AI clips (never a Pixabay one). */
export function aiClipKind(plan: Pick<ShotPlan, "povClip" | "hookClip"> | null | undefined): AiClipKind | null {
  if (plan?.povClip) return QUIET_POV_CLIPS.has(plan.povClip.id) ? "quiet-pov" : "pov";
  return plan?.hookClip?.pick?.provider === "ai" ? "hook" : null;
}

/**
 * The clip sound a video has: null without an AI clip (nothing to hear).
 * Its own choice first; an older idea that has none keeps the music it was
 * made with (a library track already set), else gets the website's choice.
 */
export function clipSoundOf(
  idea: { production: unknown; plan: unknown; musicTrack: string | null },
  websiteDefault: ClipSound = DEFAULT_CLIP_SOUND,
): ClipSound | null {
  if (!aiClipKind(idea.plan as ShotPlan | null)) return null;
  const stored = (idea.production && typeof idea.production === "object" ? idea.production : {}) as { clipSound?: unknown };
  if (isClipSound(stored.clipSound)) return stored.clipSound;
  return musicTrack(idea.musicTrack) ? "music" : websiteDefault;
}

/**
 * Whether the library music plays at all: never in a POV clip video on its
 * own sound (its clip is the whole video) - unless that clip is one of the
 * quiet ones, which would leave the video close to silent.
 */
export function musicPlays(kind: AiClipKind | null, sound: ClipSound | null): boolean {
  return !(kind === "pov" && sound === "original");
}

/** The library music's volume: under the voice, under the clip's own sound, or alone. */
export function musicVolume(voiced: boolean, sound: ClipSound | null): number {
  if (voiced) return MUSIC_VOLUME.underVoice;
  return sound === "both" ? MUSIC_VOLUME.underClip : MUSIC_VOLUME.alone;
}

/** Whether the clip's own sound is heard (Remotion: the clip plays unmuted). */
export function clipAudible(sound: ClipSound | null | undefined): boolean {
  return sound === "original" || sound === "both";
}
