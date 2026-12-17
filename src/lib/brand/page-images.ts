import "server-only";

import sharp from "sharp";

import { logoPixels, type LogoPixels } from "./site-look";

/** Bytes in, a checked picture out: decoded with sharp, so a page or a broken file is never taken for one. */

const READ = { limitInputPixels: 40_000_000, failOn: "error" } as const;

/** The logo's colours and tone, from its pixels; null when it is no image. */
export async function readLogoPixels(data: Buffer): Promise<LogoPixels | null> {
  try {
    const rgba = await sharp(data, READ).resize(96, 96, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer();
    return logoPixels(rgba);
  } catch {
    return null;
  }
}

export type CheckedPicture = { width: number; height: number; jpeg: Buffer };

const MIN = { width: 320, height: 240 };
/** Wider or taller than this is a strip, a banner or a screenshot, not a picture of something. */
const RATIO = { least: 0.55, most: 2.3 };
/** The bits of information in the picture's greys: a plain colour or a logo on white has hardly any. */
const MIN_ENTROPY = 2.2;

/** A photograph or product picture large enough to show, with a copy fitted to the banner (on white, when it is see-through); null for anything else. */
export async function checkedPicture(data: Buffer): Promise<CheckedPicture | null> {
  try {
    const meta = await sharp(data, READ).metadata();
    if (!meta.width || !meta.height || meta.format === "svg" || (meta.pages ?? 1) > 1) return null;
    // As it is seen: a phone's picture is often stored on its side.
    const turned = (meta.orientation ?? 1) >= 5;
    const [width, height] = turned ? [meta.height, meta.width] : [meta.width, meta.height];
    const ratio = width / height;
    if (width < MIN.width || height < MIN.height || ratio < RATIO.least || ratio > RATIO.most) return null;
    const { data: jpeg, info } = await sharp(data, READ).rotate().flatten({ background: "#ffffff" }).resize(720, 560, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer({ resolveWithObject: true });
    const { entropy } = await sharp(jpeg).stats();
    return entropy >= MIN_ENTROPY ? { width: info.width, height: info.height, jpeg } : null;
  } catch {
    return null;
  }
}
