import { slidePlatforms, TICKED_SLIDE_PLATFORMS } from "@/lib/social/capabilities";

import { isVideoPlatform, type VideoFormat, type VideoPlatform } from "./formats";

/**
 * Two publishing choices of 2026-12-16 (Daniel: slides to more networks, and
 * a board for the Pins posted by hand), kept in video_settings.platforms as
 * marked entries beside the platforms themselves:
 *
 *  - "slides:<platform>": slides go there automatically too;
 *  - "pin_board:<name>": the Pinterest board the customer posts to by hand.
 *
 * Whatever reads the list keeps only known platforms (isVideoPlatform), so a
 * version without this file never sees them. Only settings.ts reads and
 * writes that column.
 *
 * No server imports.
 */
const SLIDES = "slides:";
const BOARD = "pin_board:";

/** Pinterest's longest board name. */
export const BOARD_NAME_MAX = 50;

export const cleanBoardName = (raw: unknown): string | null => (typeof raw === "string" ? [...raw.replace(/\s+/g, " ").trim()].slice(0, BOARD_NAME_MAX).join("").trim() || null : null);

const isTicked = (platform: string): platform is VideoPlatform => isVideoPlatform(platform) && (TICKED_SLIDE_PLATFORMS as readonly string[]).includes(platform);

export type StoredPlatforms = { platforms: VideoPlatform[]; slidePlatforms: VideoPlatform[]; pinBoard: string | null };

export function readPlatformMarks(stored: readonly string[]): StoredPlatforms {
  return {
    platforms: stored.filter(isVideoPlatform),
    slidePlatforms: [...new Set(stored.filter((item) => item.startsWith(SLIDES)).map((item) => item.slice(SLIDES.length)))].filter(isTicked),
    pinBoard: cleanBoardName(stored.find((item) => item.startsWith(BOARD))?.slice(BOARD.length)),
  };
}

export function storePlatformMarks({ platforms, slidePlatforms: slides, pinBoard }: StoredPlatforms): string[] {
  const board = cleanBoardName(pinBoard);
  return [...platforms, ...slides.map((platform) => `${SLIDES}${platform}`), ...(board ? [`${BOARD}${board}`] : [])];
}

/**
 * Where a video of this format goes by itself: the networks the customer
 * ticked for it. Slides go to the ones that always took them (Instagram,
 * Facebook) as ticked for videos; to a network that takes them only since
 * social_formats_v2 they go once it is ticked for slides - a customer who
 * ticked YouTube or LinkedIn for videos never asked for slides there.
 */
export function chosenFor(format: VideoFormat, settings: { platforms: readonly VideoPlatform[]; slidePlatforms: readonly VideoPlatform[] }, formatsV2: boolean): VideoPlatform[] {
  if (format !== "carousel" || !formatsV2) return [...settings.platforms];
  return slidePlatforms(true)
    .filter(isVideoPlatform)
    .filter((platform) => (isTicked(platform) ? settings.slidePlatforms : settings.platforms).includes(platform));
}
