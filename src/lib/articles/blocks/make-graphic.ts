import sharp from "sharp";

import { safeFetch } from "@/lib/net/safe-fetch";

import type { GraphicFigure } from "./cards";
import { graphicAlt, type GraphicSpec } from "./graphic";
import { GRAPHIC_HEIGHT, GRAPHIC_WIDTH, renderGraphicPng, type GraphicLook } from "./graphic-image";
import { blockPalette } from "./look";

/**
 * The branded graphic, made and stored: the cover picture and the logo
 * fetched (public addresses only, size- and time-limited, like every other
 * picture RepGet downloads), cropped and fitted with sharp, the PNG drawn
 * (graphic-image.tsx) and stored with the article's other pictures.
 *
 * A cover or logo that cannot be fetched or read is left out - the header
 * is then the brand colour, or there is no logo - and never stops the
 * graphic. A failure to draw or store it returns null: the article goes out
 * without it.
 */

const DOWNLOAD = { maxBytes: 8 * 1024 * 1024, timeoutMs: 20_000 };
const PIXELS = 40_000_000;

export type GraphicDeps = {
  fetchImage?: (url: string) => Promise<Buffer | null>;
  store: (data: Buffer, contentType: string, name: string) => Promise<string>;
};

async function download(url: string): Promise<Buffer | null> {
  try {
    const response = await safeFetch(url, DOWNLOAD);
    if (!response.ok || !/^image\//i.test(response.headers.get("content-type") ?? "")) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
}

/** The cover, cropped to the header strip. */
export async function headerStrip(data: Buffer | null): Promise<Buffer | null> {
  if (!data) return null;
  try {
    return await sharp(data, { limitInputPixels: PIXELS, failOn: "error" }).rotate().resize(GRAPHIC_WIDTH, 250, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    return null;
  }
}

/** The logo, fitted inside 220 x 72, as a PNG with its size. */
export async function fittedLogo(data: Buffer | null): Promise<GraphicLook["logo"]> {
  if (!data) return null;
  try {
    const { data: png, info } = await sharp(data, { limitInputPixels: PIXELS, failOn: "error" })
      .resize(220, 72, { fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { data: png, width: info.width, height: info.height };
  } catch {
    return null;
  }
}

export async function makeArticleGraphic(
  input: { spec: GraphicSpec; brandColor: string | null; coverUrl: string | null; logoUrl: string | null },
  deps: GraphicDeps,
): Promise<GraphicFigure | null> {
  const fetchImage = deps.fetchImage ?? download;
  const [cover, logo] = await Promise.all([
    input.coverUrl && /^https:\/\//i.test(input.coverUrl) ? fetchImage(input.coverUrl) : null,
    input.logoUrl && /^https:\/\//i.test(input.logoUrl) ? fetchImage(input.logoUrl) : null,
  ]);
  const look: GraphicLook = { palette: blockPalette(input.brandColor), header: await headerStrip(cover), logo: await fittedLogo(logo) };
  const png = await renderGraphicPng(input.spec, look);
  const url = await deps.store(png, "image/png", input.spec.title);
  return { url, alt: graphicAlt(input.spec), width: GRAPHIC_WIDTH, height: GRAPHIC_HEIGHT };
}
