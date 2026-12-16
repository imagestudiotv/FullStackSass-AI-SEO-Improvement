import "server-only";

import { eq } from "drizzle-orm";
import sharp from "sharp";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { MULTI_PHOTO_CONTROL_KEY } from "./config";
import { NETWORK_POST_MAX_IMAGES, POST_IMAGE_MAX_WIDTH, POST_IMAGE_MIDDLE_EDGE, POST_IMAGE_THUMB_EDGE } from "./post-rules";

/**
 * A Network post's photos on the server (Daniel, 12 Dec 2026): the Admin
 * switch that allows up to 10 photos per post (Admin -> Growth Club; a
 * missing row is OFF, so one photo per post as before), and the encoding of
 * an uploaded photo - turned upright, metadata dropped (sharp writes none
 * unless asked), the photo at most 1600 px on its longest side (WebP q80),
 * a 1080 px copy of a larger one (16 Dec 2026) and a 640 px thumbnail (q75)
 * for the feed, with the stored size.
 */

export { MULTI_PHOTO_CONTROL_KEY };

/** Whether the administrators turned on several photos per post. A missing row, or one that cannot be read, is OFF. */
export async function multiPhotoEnabled(executor: Executor = db): Promise<boolean> {
  try {
    const [row] = await executor.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, MULTI_PHOTO_CONTROL_KEY)).limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[club] the multi-photo switch could not be read", error);
    return false;
  }
}

/** How many photos a post may carry now: 10 with the switch on, else 1. */
export async function postImageLimit(executor: Executor = db): Promise<number> {
  return (await multiPhotoEnabled(executor)) ? NETWORK_POST_MAX_IMAGES : 1;
}

export type EncodedPostImage = { photo: Buffer; /** Null when the photo itself is no larger. */ middle: Buffer | null; thumb: Buffer; width: number; height: number };

/** The stored photo, its 1080 px copy and its thumbnail, from the (browser-shrunk) upload. Throws when the file is not a readable image. */
export async function encodePostImage(data: Buffer): Promise<EncodedPostImage> {
  // Each output is turned upright and shrunk straight from the upload, never from another output.
  const source = sharp(data, { animated: false, failOn: "error", limitInputPixels: POST_IMAGE_MAX_INPUT_PIXELS });
  const within = (edge: number, quality: number) => source.clone().rotate().resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true }).webp({ quality });
  const [{ data: photo, info }, thumb] = await Promise.all([within(POST_IMAGE_MAX_WIDTH, 80).toBuffer({ resolveWithObject: true }), within(POST_IMAGE_THUMB_EDGE, 75).toBuffer()]);
  const middle = Math.max(info.width, info.height) > POST_IMAGE_MIDDLE_EDGE ? await within(POST_IMAGE_MIDDLE_EDGE, 78).toBuffer() : null;
  return { photo, middle, thumb, width: info.width, height: info.height };
}

/** Uploads larger than this many pixels are refused before decoding (a 4 MB file can still claim a huge canvas). */
export const POST_IMAGE_MAX_INPUT_PIXELS = 50_000_000;

/** Browsers and the CDN keep a stored photo for a year: every upload gets a new file name, so it never changes. */
export const IMMUTABLE_CACHE_SECONDS = String(365 * 24 * 60 * 60);
