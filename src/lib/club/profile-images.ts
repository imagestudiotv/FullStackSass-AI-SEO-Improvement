import "server-only";

import sharp from "sharp";

import { deleteArticleImage, isImageStorageConfigured, storeArticleImage } from "@/lib/images/storage";

/**
 * A profile's own pictures (the design's profileImageModal and the
 * showcase's productModal): the browser crops and shrinks the chosen file
 * first (so the upload stays small), then the server re-encodes it with
 * sharp at the exact size, as WebP, and stores it in the image bucket
 * (lib/images/storage.ts) under network/<profile id>/. Without storage
 * configured nothing is stored and the caller says so.
 */

export type ProfileImageKind = "logo" | "cover" | "showcase";

/** Output sizes: the logo a 512 square, the cover 1440 x 320 (4.5:1), a showcase card at most 1200 x 900. */
export const PROFILE_IMAGE_SIZES: Record<ProfileImageKind, { width: number; height: number; fit: "cover" | "inside" }> = {
  logo: { width: 512, height: 512, fit: "cover" },
  cover: { width: 1440, height: 320, fit: "cover" },
  showcase: { width: 1200, height: 900, fit: "inside" },
};

/** The original file's limit (the design: "up to 10 MB"); the browser checks it before shrinking. */
export const PROFILE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const UPLOAD_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export type ImageError = "storage" | "type" | "size" | "read";

export async function encodeProfileImage(data: Buffer, kind: ProfileImageKind): Promise<Buffer> {
  const size = PROFILE_IMAGE_SIZES[kind];
  return sharp(data, { animated: false })
    .rotate()
    .resize(size.width, size.height, size.fit === "cover" ? { fit: "cover", position: "attention" } : { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84, alphaQuality: 100 })
    .toBuffer();
}

export async function storeProfileImage(profileId: string, kind: ProfileImageKind, file: unknown): Promise<{ ok: true; url: string } | { ok: false; error: ImageError }> {
  if (!isImageStorageConfigured()) return { ok: false, error: "storage" };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "read" };
  if (!UPLOAD_TYPES.includes(file.type)) return { ok: false, error: "type" };
  if (file.size > PROFILE_IMAGE_MAX_BYTES) return { ok: false, error: "size" };
  let webp: Buffer;
  try {
    webp = await encodeProfileImage(Buffer.from(await file.arrayBuffer()), kind);
  } catch {
    return { ok: false, error: "read" };
  }
  const url = await storeArticleImage("network", profileId, webp, "image/webp", kind);
  return { ok: true, url };
}

/** Best effort: removes a replaced picture when this profile uploaded it (never a blog or team picture in the same bucket). */
export async function dropProfileImage(profileId: string, url: string | null | undefined): Promise<void> {
  if (!url || !url.includes(`/network/${profileId}/`)) return;
  try {
    await deleteArticleImage(url);
  } catch (error) {
    console.error("[club] an old profile picture could not be deleted", error);
  }
}
