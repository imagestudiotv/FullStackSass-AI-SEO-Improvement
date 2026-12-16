import "server-only";

import sharp from "sharp";

import { uploadFromUrl, uploadPicture } from "@/lib/social/bundle";
import { PICTURE_LIMITS, splitSlides } from "@/lib/social/capabilities";

import type { VideoPlatform } from "./formats";

/**
 * The slides as the networks take them (2026-12-16). RepGet's slides are PNG
 * files of 1080x1350, which can be several megabytes: over Facebook's 4 MB,
 * and far over the 1 MB Bluesky takes. So they go out as JPEGs, small enough
 * for every network (PICTURE_LIMITS): one set shared by all but Bluesky, and
 * Bluesky's own first four. Nothing is stored: the files go straight to
 * bundle.social, and the customer's own download stays the original.
 */

const QUALITIES = [92, 84, 74, 62];
const SCALES = [1, 0.85, 0.7, 0.55];
const FETCH_MS = 30_000;
const MAX_SOURCE_BYTES = 25 * 1024 * 1024;

/** A slide as a JPEG within the limits, as sharp as they allow; null when none fits. */
export async function slideJpeg(source: Uint8Array, limits: { maxBytes: number; maxWidth: number }): Promise<Buffer | null> {
  // A transparent slide would turn black in a JPEG: white under it.
  const flat = await sharp(source).rotate().flatten({ background: "#ffffff" }).resize({ width: limits.maxWidth, withoutEnlargement: true }).png({ compressionLevel: 1 }).toBuffer();
  const width = (await sharp(flat).metadata()).width ?? limits.maxWidth;
  for (const scale of SCALES) {
    for (const quality of QUALITIES) {
      // 4:4:4: coloured text on a slide keeps its edges.
      const out = await sharp(flat).resize({ width: Math.round(width * scale) }).jpeg({ quality, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
      if (out.byteLength <= limits.maxBytes) return out;
    }
  }
  return null;
}

async function read(url: string): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_MS), cache: "no-store" });
  if (!response.ok) throw new Error(`The slide could not be read (${response.status})`);
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.byteLength === 0 || data.byteLength > MAX_SOURCE_BYTES) throw new Error("The slide could not be read");
  return data;
}

/**
 * Uploads a post's slides for one network, each file once however many
 * networks share it. A slide that cannot be converted goes as it is (bundle.social
 * takes PNG) - except to Bluesky, which would refuse it: there it is an
 * error, for Bluesky alone.
 */
export function slideUploader(teamId: string, slides: readonly string[]) {
  const sources = new Map<string, Promise<Uint8Array>>();
  const shared = new Map<string, Promise<string>>();
  const source = (url: string) => {
    if (!sources.has(url)) sources.set(url, read(url));
    return sources.get(url)!;
  };
  const name = (url: string) => `slide-${slides.indexOf(url) + 1}.jpg`;

  const forAll = async (url: string): Promise<string> => {
    const picture = await source(url)
      .then((data) => slideJpeg(data, PICTURE_LIMITS.shared))
      .catch((error) => {
        console.warn("[video] a slide was not converted; sent as it is", { error: error instanceof Error ? error.message : String(error) });
        return null;
      });
    return picture ? uploadPicture(teamId, picture, name(url)) : uploadFromUrl(teamId, url);
  };

  return async (platform: VideoPlatform): Promise<string[]> => {
    const ids: string[] = [];
    if (platform === "bluesky") {
      for (const url of splitSlides("bluesky", slides).first) {
        const picture = await source(url).then((data) => slideJpeg(data, PICTURE_LIMITS.bluesky));
        if (!picture) throw new Error("The slides could not be made small enough for Bluesky");
        ids.push(await uploadPicture(teamId, picture, name(url)));
      }
      return ids;
    }
    for (const url of slides) {
      if (!shared.has(url)) shared.set(url, forAll(url));
      ids.push(await shared.get(url)!);
    }
    return ids;
  };
}
