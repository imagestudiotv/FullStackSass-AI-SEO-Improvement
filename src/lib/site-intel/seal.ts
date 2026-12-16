import sharp from "sharp";

import { SEAL, SEAL_SIZE } from "./seal-script";

/** JPEG softens a small square's colour: this close is close enough. */
const CLOSE = 70;

/** Where the square is, or null: one solid block of its colour and its size. */
function findSeal(pixels: Buffer, width: number, size: number): { left: number; top: number; right: number; bottom: number } | null {
  let count = 0;
  const box = { left: Infinity, top: Infinity, right: -1, bottom: -1 };
  for (let index = 0; index < pixels.length; index += 3) {
    if (Math.abs(pixels[index] - SEAL.r) > CLOSE || Math.abs(pixels[index + 1] - SEAL.g) > CLOSE || Math.abs(pixels[index + 2] - SEAL.b) > CLOSE) continue;
    const at = index / 3;
    const x = at % width;
    const y = (at - x) / width;
    count += 1;
    if (x < box.left) box.left = x;
    if (x > box.right) box.right = x;
    if (y < box.top) box.top = y;
    if (y > box.bottom) box.bottom = y;
  }
  if (count < size * size * 0.5) return null;
  const [wide, high] = [box.right - box.left + 1, box.bottom - box.top + 1];
  // Anything larger is the page's own colour: what is the square cannot be told.
  return wide <= size * 1.5 && high <= size * 1.5 ? box : null;
}

/**
 * The picture with its square painted over (seal-script.ts), or null when the
 * square is not to be seen: then neither is what the script added.
 */
export async function unseal(image: Buffer, contentType: string, scale: number): Promise<Buffer | null> {
  try {
    const { data, info } = await sharp(image).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
    const found = findSeal(data, info.width, SEAL_SIZE * scale);
    if (!found) return null;
    // A little wider than the square: JPEG lets its colour run over the edge.
    const edge = Math.round(4 * scale);
    const left = Math.max(0, found.left - edge);
    const top = Math.max(0, found.top - edge);
    const width = Math.min(info.width, found.right + 1 + edge) - left;
    const height = Math.min(info.height, found.bottom + 1 + edge) - top;
    // The section's empty margin goes on above it, or else below.
    const from = top >= height ? top - height : top + height;
    const margin = await sharp(image).extract({ left, top: from, width, height }).png().toBuffer();
    const painted = sharp(image).composite([{ input: margin, left, top }]);
    return await (contentType === "image/png" ? painted.png() : contentType === "image/webp" ? painted.webp({ quality: 90 }) : painted.jpeg({ quality: 90 })).toBuffer();
  } catch {
    return null;
  }
}
