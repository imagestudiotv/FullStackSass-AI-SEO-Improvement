/**
 * A post's video and its still picture (Daniel, 16 Dec 2026: videos were
 * heavy in the feed). The browser takes the still when the video is chosen
 * (components/network/post-video-upload.ts) and the video's file name says
 * it is there, with the video's size, so no column is needed:
 * "<base>-p1080x1920.mp4" has its still at "<base>-p1080x1920.jpg". A video
 * from before, or one whose still could not be made, has neither. Pure,
 * browser-safe.
 */

export type VideoSize = { width: number; height: number };

/** Only in our video bucket, in a Network profile's folder (feed-actions.ts videoFolder). */
const WITH_STILL = /^(.*\/video-files\/network-[0-9a-f-]{36}\/media\/\d{13}-[a-z0-9]{1,12}-p(\d{1,5})x(\d{1,5}))\.(?:mp4|mov|webm)$/i;

/** The still's longest side: sharp at the feed's width, around 100 KB. */
export const VIDEO_STILL_EDGE = 1080;
export const VIDEO_STILL_MAX_BYTES = 1024 * 1024;

/** A size as the browser measured it, checked; null when it is not one. */
export function cleanVideoSize(raw: unknown): VideoSize | null {
  const value = (raw ?? {}) as Record<string, unknown>;
  const [width, height] = [Math.round(Number(value.width)), Math.round(Number(value.height))];
  return width >= 16 && height >= 16 && width <= 16384 && height <= 16384 ? { width, height } : null;
}

/** The end of the file name of a video that has a still. */
export function stillMark(size: VideoSize): string {
  return `-p${size.width}x${size.height}`;
}

/** The video's still and size, from its address; null for one without. */
export function videoStill(videoUrl: string | null | undefined): ({ url: string } & VideoSize) | null {
  const match = WITH_STILL.exec(String(videoUrl ?? ""));
  const size = match ? cleanVideoSize({ width: match[2], height: match[3] }) : null;
  return match && size ? { url: `${match[1]}.jpg`, ...size } : null;
}

/**
 * The address that shows a video's first picture before Play, for one
 * without a still (18 Dec 2026: phones drew a black box). The media fragment
 * makes the browser fetch and draw that moment from the start of the file;
 * with preload="metadata" the rest stays unloaded, as in the customers' own
 * videos (components/videos/made-list.tsx).
 */
export function firstPicture(videoUrl: string): string {
  return videoUrl.includes("#") ? videoUrl : `${videoUrl}#t=0.1`;
}
