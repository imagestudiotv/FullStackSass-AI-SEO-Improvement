/**
 * The logo and cover reframe editor's arithmetic (Daniel, 12 Dec 2026: "the
 * cover can't be reframed"). Pure and browser-safe: the editor
 * (components/network/profile-crop.tsx) moves and zooms a crop rectangle
 * over the original picture; the server (lib/club/profile-images.ts) checks
 * the same rectangle again and cuts the stored original with it.
 *
 * A crop is in the original's pixels: { x, y, width, height }, always the
 * output's shape (the cover 1440 x 320, 4.5:1; the logo a square), never
 * outside the picture, at most MAX_ZOOM times smaller than the largest crop
 * that fits.
 */

export type CropRect = { x: number; y: number; width: number; height: number };
export type CropKind = "logo" | "cover";

/** width / height of what is cut: the cover's 1440 x 320, the logo's square. */
export const CROP_ASPECT: Record<CropKind, number> = { cover: 1440 / 320, logo: 1 };
/** The profile's header shows the cover 6.3 wide to 1 high (the 16 Dec 2026 design; network-dec12.css): the middle of the crop. Business Meet and the carousel show other parts of it. */
export const COVER_SHOWN_RATIO = 6.3;
export const MAX_ZOOM = 5;
/** The original kept for reframing: at most this wide (WebP). */
export const PROFILE_SOURCE_MAX_WIDTH = 2880;

/** The largest crop of this shape inside the picture (zoom 1). */
export function maxCropWidth(imageWidth: number, imageHeight: number, aspect: number): number {
  return Math.max(1, Math.min(imageWidth, imageHeight * aspect));
}

/** The largest crop, centred: where a new picture starts. */
export function defaultCrop(imageWidth: number, imageHeight: number, aspect: number): CropRect {
  const width = maxCropWidth(imageWidth, imageHeight, aspect);
  const height = width / aspect;
  return round({ x: (imageWidth - width) / 2, y: (imageHeight - height) / 2, width, height });
}

/** A crop made valid: the right shape, between the largest and MAX_ZOOM times smaller, inside the picture. */
export function clampCrop(crop: CropRect, imageWidth: number, imageHeight: number, aspect: number): CropRect {
  const largest = maxCropWidth(imageWidth, imageHeight, aspect);
  const width = Math.min(largest, Math.max(largest / MAX_ZOOM, Number.isFinite(crop.width) ? crop.width : largest));
  const height = width / aspect;
  const x = Math.min(Math.max(0, Number.isFinite(crop.x) ? crop.x : 0), imageWidth - width);
  const y = Math.min(Math.max(0, Number.isFinite(crop.y) ? crop.y : 0), imageHeight - height);
  return { x, y, width, height };
}

/** Whole pixels, still inside the picture (what the server cuts). */
export function roundCrop(crop: CropRect, imageWidth: number, imageHeight: number): CropRect {
  const width = Math.max(1, Math.min(imageWidth, Math.round(crop.width)));
  const height = Math.max(1, Math.min(imageHeight, Math.round(crop.height)));
  return { x: Math.min(Math.max(0, Math.round(crop.x)), imageWidth - width), y: Math.min(Math.max(0, Math.round(crop.y)), imageHeight - height), width, height };
}

function round(crop: CropRect): CropRect {
  return { x: Math.round(crop.x), y: Math.round(crop.y), width: Math.round(crop.width), height: Math.round(crop.height) };
}

/** The zoom a crop stands for (1 = the largest crop). */
export function cropZoom(crop: CropRect, imageWidth: number, imageHeight: number, aspect: number): number {
  return maxCropWidth(imageWidth, imageHeight, aspect) / Math.max(1, crop.width);
}

/** The crop at another zoom, around the same centre. */
export function zoomCrop(crop: CropRect, zoom: number, imageWidth: number, imageHeight: number, aspect: number): CropRect {
  const z = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const width = maxCropWidth(imageWidth, imageHeight, aspect) / z;
  const cx = crop.x + crop.width / 2;
  const cy = crop.y + crop.height / 2;
  return clampCrop({ x: cx - width / 2, y: cy - width / aspect / 2, width, height: width / aspect }, imageWidth, imageHeight, aspect);
}

/** The crop moved by (dx, dy) of the original's pixels. */
export function moveCrop(crop: CropRect, dx: number, dy: number, imageWidth: number, imageHeight: number, aspect: number): CropRect {
  return clampCrop({ ...crop, x: crop.x + dx, y: crop.y + dy }, imageWidth, imageHeight, aspect);
}

/** A crop sent by the browser or read back: checked against the picture's size; null when it is not a crop at all. */
export function cleanCrop(raw: unknown, imageWidth: number, imageHeight: number, aspect: number): CropRect | null {
  if (!raw || typeof raw !== "object" || !(imageWidth > 0) || !(imageHeight > 0)) return null;
  const value = raw as Record<string, unknown>;
  const numbers = ["x", "y", "width", "height"].map((key) => Number(value[key]));
  if (numbers.some((n) => !Number.isFinite(n)) || numbers[2] <= 0) return null;
  const [x, y, width] = numbers;
  return roundCrop(clampCrop({ x, y, width, height: width / aspect }, imageWidth, imageHeight, aspect), imageWidth, imageHeight);
}

/** The part of the cover the profile's header shows: the middle band of the frame, as shares of its height (top, height). */
export function shownBand(aspect: number = CROP_ASPECT.cover): { top: number; height: number } {
  const height = Math.min(1, aspect / COVER_SHOWN_RATIO);
  return { top: (1 - height) / 2, height };
}

export type ReframeSource = { url: string; crop: CropRect | null };

/**
 * What "Reposition" frames again, or null when it can't be offered: the
 * kept original (with its crop), else the shown picture itself when it was
 * uploaded before originals were kept - but only a file in the profile's own
 * folder (network/<profile id>/, what reframeProfileImage accepts). A team
 * logo or a logo set from an address can't be reframed. `pathOf` reads a
 * stored file's key from its address (lib/images/storage.ts storedImagePath).
 */
export function reframeSource(
  profileId: string,
  picture: { shown: string | null | undefined; kept?: string | null; crop?: CropRect | null },
  pathOf: (url: string) => string | null,
): ReframeSource | null {
  if (!picture.shown) return null;
  const ours = (url: string | null | undefined) => {
    const path = url ? pathOf(url) : null;
    return Boolean(path && !path.includes("..") && path.startsWith(`network/${profileId}/`));
  };
  if (picture.kept && ours(picture.kept)) return { url: picture.kept, crop: picture.crop ?? null };
  return ours(picture.shown) ? { url: picture.shown, crop: null } : null;
}
