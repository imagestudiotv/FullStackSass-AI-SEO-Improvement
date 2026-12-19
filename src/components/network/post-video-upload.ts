"use client";

import { preparePostVideoAction } from "@/lib/club/feed-actions";
import { fitWithin } from "@/lib/club/post-rules";
import { VIDEO_STILL_EDGE, VIDEO_STILL_MAX_BYTES, type VideoSize } from "@/lib/club/post-video";

/**
 * Sends a post's video straight to storage (Daniel, 16 Dec 2026): first a
 * still of it, taken here, so the feed shows that and downloads nothing of
 * the video until somebody plays it; then the video, kept by browsers and
 * the CDN for a year (every upload is a new file).
 *
 * The video itself is sent as it is, with its sound. Making it smaller in
 * the browser was weighed and left out: MediaRecorder works in real time (a
 * two-minute clip takes two minutes with the page in front), drops pictures
 * on a slow phone without saying so and, in Firefox, gives a WebM older
 * iPhones do not play; WebCodecs needs a file reader and writer, which are
 * libraries. Neither can promise an undamaged post.
 *
 * A still that cannot be made (a browser that does not play the file, a
 * slow phone) or sent never holds the video back.
 */

export type VideoStill = { blob: Blob } & VideoSize;

/** How long the still may take before the video goes without it. */
const STILL_TIMEOUT_MS = 8000;
const YEAR_SECONDS = String(365 * 24 * 60 * 60);

function once(target: HTMLVideoElement, event: string, signal: AbortSignal): Promise<void> {
  const happened = new Promise<void>((resolve, reject) => {
    target.addEventListener(event, () => resolve(), { once: true, signal });
    target.addEventListener("error", () => reject(new Error("unreadable")), { once: true, signal });
    signal.addEventListener("abort", () => reject(new Error("timeout")), { once: true });
  });
  // Nobody may be waiting any more when the still is given up.
  happened.catch(() => undefined);
  return happened;
}

/** The picture a loaded video shows now, as JPEG, which every browser writes. Null when it cannot be drawn or read; never throws. */
export async function frameOf(video: HTMLVideoElement): Promise<Blob | null> {
  try {
    if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return null;
    const size = fitWithin(video.videoWidth, video.videoHeight, VIDEO_STILL_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(video, 0, 0, size.width, size.height);
    // Nothing was drawn (the middle is still see-through): no still rather than a black one.
    if (context.getImageData(Math.floor(size.width / 2), Math.floor(size.height / 2), 1, 1).data[3] === 0) return null;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
    return blob && blob.size > 0 ? blob : null;
  } catch {
    return null;
  }
}

/** A still from just after the start (the first picture is often black), as JPEG. Null when it cannot be made; never throws. */
export async function captureStill(file: File, timeoutMs: number = STILL_TIMEOUT_MS): Promise<VideoStill | null> {
  const stop = new AbortController();
  const timer = window.setTimeout(() => stop.abort(), timeoutMs);
  let url: string | null = null;
  let video: HTMLVideoElement | null = null;
  try {
    url = URL.createObjectURL(file);
    video = document.createElement("video");
    // Muted and inline: iPhones load nothing otherwise.
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    // Not "loadeddata": an iPhone loads a picture only once the video is moved.
    const loaded = once(video, "loadedmetadata", stop.signal);
    video.src = url;
    video.load();
    await loaded;
    const { videoWidth, videoHeight, duration } = video;
    if (!videoWidth || !videoHeight) return null;
    const seeked = once(video, "seeked", stop.signal);
    video.currentTime = Number.isFinite(duration) ? Math.min(0.5, duration / 4) : 0.1;
    await seeked;
    if (video.readyState < 2) return null;
    const blob = await frameOf(video);
    return blob && blob.size <= VIDEO_STILL_MAX_BYTES ? { blob, width: videoWidth, height: videoHeight } : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    stop.abort();
    video?.removeAttribute("src");
    if (url) URL.revokeObjectURL(url);
  }
}

/**
 * PUTs a file to its signed address with the year-long cache, the way
 * Supabase's own browser library does (a form, so the request needs no
 * unusual header). If storage refuses the form, the file is sent plainly,
 * as before 16 Dec 2026: it then has the default one-hour cache.
 */
async function put(signedUrl: string, body: Blob, type: string): Promise<boolean> {
  try {
    const form = new FormData();
    form.append("cacheControl", YEAR_SECONDS);
    form.append("", body.type === type ? body : new Blob([body], { type }));
    if ((await fetch(signedUrl, { method: "PUT", body: form })).ok) return true;
  } catch {
    // Tried again below.
  }
  return (await fetch(signedUrl, { method: "PUT", headers: { "content-type": type }, body })).ok;
}

/** Uploads the video (and its still) for a post; its public address. Throws an Error whose message is preparePostVideoAction's code, or "generic". */
export async function uploadPostVideo(file: File, asProfileId: string): Promise<string> {
  const prepare = async (size: VideoSize | null) => {
    const prepared = await preparePostVideoAction({ type: file.type, size: file.size, still: size }, asProfileId);
    if (!prepared.ok) throw new Error(prepared.error);
    return prepared;
  };
  const still = await captureStill(file);
  let target = await prepare(still ? { width: still.width, height: still.height } : null);
  if (still && target.stillUrl && !(await put(target.stillUrl, still.blob, "image/jpeg").catch(() => false))) {
    // The name would promise a still that is not there: a new address without one.
    target = await prepare(null);
  }
  if (!(await put(target.signedUrl, file, file.type))) throw new Error("generic");
  return target.publicUrl;
}
