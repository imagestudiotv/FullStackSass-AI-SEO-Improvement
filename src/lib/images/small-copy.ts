/**
 * The smaller copy of a Network picture (Daniel, 16 Dec 2026: "lighter
 * pictures"), told from the picture's own file name, so no column is needed:
 * "<base>-v1080.webp" says that "<base>-w1080.webp" - the same picture, at
 * most 1080 px on its longest side - was stored beside it first
 * (lib/images/storage.ts storePictureWithSmall). Every other name, so every
 * picture from before, has none and is used as it is. Pure, browser-safe.
 */

/** A base is storePictureWithSmall's: an optional word, the time and a random part. Only in our bucket's network/ folder. */
const WITH_SMALL = /^((?:https?:\/\/[^?#]+\/article-images\/)?network\/(?:[^/?#]+\/)+(?:[a-z]+-)?\d{13}-[a-z0-9]{1,12})-v(\d{2,4})\.webp$/;

export type SmallCopy = { url: string; /** Its longest side, in pixels. */ edge: number };

/** The smaller copy of a stored picture, from its public address or its key in the bucket; null when it has none. */
export function smallCopy(urlOrPath: string | null | undefined): SmallCopy | null {
  const match = WITH_SMALL.exec(String(urlOrPath ?? ""));
  return match ? { url: `${match[1]}-w${match[2]}.webp`, edge: Number(match[2]) } : null;
}

/** The smaller copy's address when there is one, else the picture itself. */
export function smallest(url: string): string {
  return smallCopy(url)?.url ?? url;
}

/**
 * A picture on somebody else's server (a website's favicon or og:image shown
 * as a new profile's logo and cover, lib/club/funnel.ts): it can be slow,
 * refuse us or disappear, so it is drawn with no referrer and a fallback.
 */
export function isHotLinked(url: string | null | undefined): boolean {
  const value = String(url ?? "");
  return /^https?:\/\//i.test(value) && !value.includes("/storage/v1/object/public/") && !/^https?:\/\/(?:www\.)?repget\.com\//i.test(value);
}
