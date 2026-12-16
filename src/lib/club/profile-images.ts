import "server-only";

import sharp from "sharp";

import { deleteArticleImage, isImageStorageConfigured, readStoredFile, storeArticleImage, storedImagePath, storePictureWithSmall } from "@/lib/images/storage";

import { cleanCrop, CROP_ASPECT, defaultCrop, PROFILE_SOURCE_MAX_WIDTH, type CropRect } from "./profile-crop";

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

/**
 * The smaller copy stored beside each (16 Dec 2026: a 512 px logo was sent
 * for a 33 px circle), at most this many pixels on its longest side
 * (lib/images/small-copy.ts): a logo in lists, a cover on the "Businesses
 * you might like" cards, a showcase card.
 */
export const PROFILE_IMAGE_SMALL_EDGE: Record<ProfileImageKind, number> = { logo: 160, cover: 720, showcase: 640 };

/** Stores a shown picture with its smaller copy under network/<profile id>/: a new name each time, cached for a year. */
async function storeShown(profileId: string, kind: ProfileImageKind, webp: Buffer): Promise<string> {
  const edge = PROFILE_IMAGE_SMALL_EDGE[kind];
  let small: { data: Buffer; edge: number } | null = null;
  try {
    const { width = 0, height = 0 } = await sharp(webp).metadata();
    // A picture already that small needs no copy.
    if (Math.max(width, height) > edge) small = { data: await sharp(webp).resize({ width: edge, height: edge, fit: "inside" }).webp({ quality: 84, alphaQuality: 100 }).toBuffer(), edge };
  } catch (error) {
    console.error("[club] a profile picture's smaller copy was not made", error);
  }
  return storePictureWithSmall(`network/${profileId}`, kind, webp, small);
}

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
  const url = await storeShown(profileId, kind, webp);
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

/* ------------------------------------------------------------------------- */
/* Reframing (Daniel, 12 Dec 2026: "the cover can't be reframed"): the        */
/* original is kept (WebP, at most 2880 px wide) with the crop chosen in the  */
/* editor (lib/club/profile-crop.ts), and the shown logo / cover is cut from  */
/* it here - on upload, and again on "Reposition" without a new upload.       */
/* ------------------------------------------------------------------------- */

/** The upload's limit: the browser sends the original already shrunk to 2880 px wide, so this is generous and stays under Vercel's 4.5 MB. */
export const PROFILE_SOURCE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

/** The kept original: upright, metadata dropped, at most PROFILE_SOURCE_MAX_WIDTH wide, WebP; with its size. */
export async function encodeProfileSource(data: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { data: out, info } = await sharp(data, { animated: false, failOn: "error" })
    .rotate()
    .resize({ width: PROFILE_SOURCE_MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: 85, alphaQuality: 100 })
    .toBuffer({ resolveWithObject: true });
  return { data: out, width: info.width, height: info.height };
}

/** The shown logo (512 square) or cover (1440 x 320) cut from the original with the crop. */
export async function cropProfileImage(source: Buffer, kind: "logo" | "cover", crop: CropRect): Promise<Buffer> {
  const size = PROFILE_IMAGE_SIZES[kind];
  // The kept original is already upright with no EXIF (encodeProfileSource), so the crop applies as drawn.
  return sharp(source, { animated: false })
    .extract({ left: crop.x, top: crop.y, width: crop.width, height: crop.height })
    .resize(size.width, size.height, { fit: "cover" })
    .webp({ quality: 84, alphaQuality: 100 })
    .toBuffer();
}

/** The picture's size (for checking a crop against it). */
export async function imageSize(data: Buffer): Promise<{ width: number; height: number }> {
  const meta = await sharp(data, { animated: false }).metadata();
  // .rotate() does not change metadata's numbers: an EXIF-turned picture swaps them.
  const turned = (meta.orientation ?? 1) >= 5;
  return { width: (turned ? meta.height : meta.width) ?? 0, height: (turned ? meta.width : meta.height) ?? 0 };
}

export type FramedImage = { url: string; sourceUrl: string; crop: CropRect };

/**
 * A new logo or cover from an upload: the original kept, the crop checked
 * (the largest centred one when none came), the shown picture cut and both
 * stored under network/<profile id>/, cached for a year (new names each time).
 */
export async function storeFramedProfileImage(profileId: string, kind: "logo" | "cover", file: unknown, rawCrop: unknown): Promise<{ ok: true; image: FramedImage } | { ok: false; error: ImageError }> {
  if (!isImageStorageConfigured()) return { ok: false, error: "storage" };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "read" };
  if (!UPLOAD_TYPES.includes(file.type)) return { ok: false, error: "type" };
  if (file.size > PROFILE_SOURCE_UPLOAD_MAX_BYTES) return { ok: false, error: "size" };
  let source: { data: Buffer; width: number; height: number };
  let shown: Buffer;
  let crop: CropRect;
  try {
    source = await encodeProfileSource(Buffer.from(await file.arrayBuffer()));
    const aspect = CROP_ASPECT[kind];
    crop = cleanCrop(rawCrop, source.width, source.height, aspect) ?? defaultCrop(source.width, source.height, aspect);
    shown = await cropProfileImage(source.data, kind, crop);
  } catch {
    return { ok: false, error: "read" };
  }
  const options = { cacheControl: String(365 * 24 * 60 * 60) };
  const sourceUrl = await storeArticleImage("network", profileId, source.data, "image/webp", `${kind}-original`, options);
  const url = await storeShown(profileId, kind, shown);
  return { ok: true, image: { url, sourceUrl, crop } };
}

/** "Reposition": the shown picture cut again from the kept original (or, for one uploaded before originals were kept, from itself). */
export async function reframeProfileImage(profileId: string, kind: "logo" | "cover", sourceUrl: string, rawCrop: unknown): Promise<{ ok: true; url: string; crop: CropRect } | { ok: false; error: ImageError }> {
  if (!isImageStorageConfigured()) return { ok: false, error: "storage" };
  const path = storedImagePath(sourceUrl);
  if (!path || path.includes("..") || !path.startsWith(`network/${profileId}/`)) return { ok: false, error: "read" };
  const stored = await readStoredFile(path, 20 * 1024 * 1024);
  if (!stored?.data) return { ok: false, error: "read" };
  let shown: Buffer;
  let crop: CropRect;
  try {
    const size = await imageSize(stored.data);
    const cleaned = cleanCrop(rawCrop, size.width, size.height, CROP_ASPECT[kind]);
    if (!cleaned) return { ok: false, error: "read" };
    crop = cleaned;
    shown = await cropProfileImage(stored.data, kind, crop);
  } catch {
    return { ok: false, error: "read" };
  }
  const url = await storeShown(profileId, kind, shown);
  return { ok: true, url, crop };
}
