import { normalizeLanguage } from "@/lib/websites/languages";

import type { BannerGuard } from "./banner-guard";
import type { BannerWords } from "./banner-html";

/**
 * "Reuse article banners" (Daniel, 22 Dec 2026: "if the banner is the same why
 * we should recreate it and spending"), the rule. Pure; the rows are read and
 * written by banner-reuse-store.ts, and banner-context.ts decides with it.
 *
 * SAVED: the words the model wrote for an article, only when all six texts
 * came back and each passed every check (banner-text.ts, and own-words.ts in
 * a guarded article) - nothing refused, nothing replaced by the plain wording
 * or by a line built from the offer.
 *
 * USED AGAIN, instead of a model call, for a later article of the SAME
 * website, in the same language, whose button opens the same address, and,
 * in a guarded article, about the same offer (a guarded article never uses an
 * ordinary article's words, nor the other way round). And only when every
 * text passes the checks again against THIS article: what the business says
 * now, this article's title and keyword (a number the earlier title allowed
 * is not allowed by another one).
 *
 * A LITTLE VARIETY: one saved set serves at most REUSE_LIMIT more articles
 * and only for REUSE_MAX_AGE_DAYS; then the next article gets new words (one
 * model call), saved in their turn. So one paid call serves up to six
 * articles, and readers see the words change from time to time. With several
 * sets that may still be used, the least used goes first, then the newest.
 *
 * The customer's own texts from Article Settings still win over any of these
 * words (banner-html.ts bannerContents), as before.
 */

export const REUSE_LIMIT = 5;
export const REUSE_MAX_AGE_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** All six texts of the banners, each one set. */
export type FullBannerWords = {
  headerLine: string;
  footerHeadline: string;
  footerLine: string;
  buttonText: string;
  label: string;
  tagline: string;
};

const FIELDS = ["headerLine", "footerHeadline", "footerLine", "buttonText", "label", "tagline"] as const;

/** Which articles may share words: the website, its language, the button's address, the offer. */
export type BannerWordsKey = { websiteId: string; language: string; target: string; offerKey: string };

/** The six texts when every one is a non-empty string, else null. Reads a stored row as well. */
export function fullBannerWords(value: unknown): FullBannerWords | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const words = {} as FullBannerWords;
  for (const field of FIELDS) {
    const text = record[field];
    if (typeof text !== "string" || !text.trim()) return null;
    words[field] = text;
  }
  return words;
}

/**
 * The words to save, or null. `written`: the model's checked answer
 * (banner-text.ts parseBannerWords: a refused text is null there). `used`:
 * the words the banners really show; in a guarded article they come from
 * groundedBannerWords, which replaces a text own-words.ts refuses.
 */
export function savableBannerWords(written: BannerWords | null, used: BannerWords | null): FullBannerWords | null {
  const full = fullBannerWords(written);
  if (!full || !used) return null;
  return FIELDS.every((field) => used[field] === full[field]) ? full : null;
}

/** The button's address as one key: no fragment, the host in lower case, no "/" at the end of the path. */
export function bannerTarget(url: string): string {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    parsed.hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
    const text = parsed.toString();
    return parsed.search ? text : text.replace(/\/+$/, "");
  } catch {
    return url.trim();
  }
}

/** "Romanian", "ro" and "ro-RO" are one language; none is English, as banner-text.ts asks. */
export function bannerLanguage(language: string | null | undefined): string {
  const value = language?.trim() || "English";
  return normalizeLanguage(value) ?? normalizeLanguage(value.split(/[-_]/)[0] ?? null) ?? value.toLowerCase();
}

/** "" for an ordinary article; in a guarded one its offer (name, price, page), or "own" without one. */
export function bannerOfferKey(guard: BannerGuard | null | undefined): string {
  if (!guard) return "";
  const offer = guard.offer;
  if (!offer) return "own";
  const fold = (text: string | null) => (text ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
  return `offer:${[fold(offer.name), fold(offer.price), fold(offer.url)].join("|")}`.slice(0, 500);
}

export type SavedBannerWords = { id: string; words: unknown; uses: number; createdAt: Date };

/**
 * The saved set this article may use (see the module note), or null.
 * `candidates`: the website's sets for the same key, written for an article
 * (not themselves reused). `accepts`: the checks of this article.
 */
export function pickSavedBannerWords(
  candidates: readonly SavedBannerWords[],
  accepts: (words: FullBannerWords) => boolean,
  now: Date,
): (SavedBannerWords & { words: FullBannerWords }) | null {
  const usable = candidates
    .filter((one) => one.uses < REUSE_LIMIT && now.getTime() - one.createdAt.getTime() < REUSE_MAX_AGE_DAYS * DAY_MS)
    .map((one) => ({ ...one, words: fullBannerWords(one.words) }))
    .filter((one): one is SavedBannerWords & { words: FullBannerWords } => one.words !== null && accepts(one.words))
    .sort((a, b) => a.uses - b.uses || b.createdAt.getTime() - a.createdAt.getTime());
  return usable[0] ?? null;
}
