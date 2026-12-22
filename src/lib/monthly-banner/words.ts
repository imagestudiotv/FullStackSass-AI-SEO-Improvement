import { load } from "cheerio/slim";

import { claimsNothing } from "@/lib/articles/blocks/own-words";

/**
 * The monthly banner's words (client, 22 Dec 2026; docs/monthly-banner.md): the business's name, one short headline
 * and one line, taken from what RepGet already has about the website. NO MODEL CALL and NOTHING MADE UP: every word is
 * one the business wrote itself, or the website analysis's own description. Pure, so the rules are tested without a
 * database or a network.
 *
 * WHERE THE WORDS COME FROM, the first that gives a usable headline:
 *  1. "settings": the banner headline and line the customer typed in Article settings (the article banners' own
 *     words, BannerCustom). Theirs, so they are used as written (only shortened to fit).
 *  2. "homepage": the homepage's main heading (h1), else a part of its <title> that is not the name; the line is its
 *     meta description's first sentence. Read this month, so a changed homepage gives a new banner.
 *  3. "analysis": only for an English website (the analysis writes in English): the first sentence of the website
 *     analysis's description, as the headline, with no line.
 * Without a name, or without a headline from any of them, there is no banner this month (skipped, with the reason).
 *
 * THE CHECK (homepage and analysis words only): no figure at all (no price, percentage, year or count) and no claim
 * (free, discount, guarantee, cheap, best, fast delivery, urgency... claimsNothing, the article banners' own list in
 * nine languages). A banner is shared all month long: an offer or a number from the day it was read could be over by
 * then, and a figure we did not check is not repeated. No pictograms (the picture's font has none), no generic page
 * names ("Home", "Welcome").
 */

export type WordsSource = "settings" | "homepage" | "analysis";

export type HomepageWords = { h1: string | null; title: string | null; description: string | null };

export type WordsInput = {
  brandName: string | null;
  /** The customer's banner words in Article settings (readBannerCustom: headerHeadline, headerLine). */
  custom: { headline: string | null; line: string | null };
  /** The homepage as read this month (or as last crawled); null when it could not be read. */
  homepage: HomepageWords | null;
  /** The website analysis: its description (English) and the website's language ("English", "German"...). */
  analysis: { description: string | null; language: string | null };
};

export type BannerWords = { brandName: string; headline: string; line: string | null; from: WordsSource };

export type WordsResult = ({ ok: true } & BannerWords) | { ok: false; reason: "no_name" | "no_words" };

export const LIMITS = { name: 60, headline: { min: 3, max: 70 }, line: { min: 12, max: 140 } } as const;

/** Pictograms and the joiners and selectors that build them: the banner's font has no emoji. */
const PICTOGRAMS = /[\p{Extended_Pictographic}\u{FE0E}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}]/gu;
const CONTROL = /[\p{Cc}\p{Cf}]/gu;
/** Separators of a page title: "Brand | Wedding films in Italy", "Home - Brand". */
const TITLE_PARTS = /\s+[|\-–—·•:»~/]\s+|\s*[|–—·•»]\s*/u;
/** Page names that say nothing about the business, in the six languages and a few more. */
const GENERIC = new Set(
  [
    "home", "homepage", "home page", "start", "startseite", "accueil", "inicio", "pagina principale", "pagina iniziale", "acasa",
    "pagina principala", "pagina de start", "welcome", "bienvenue", "bienvenido", "bienvenidos", "benvenuti", "benvenuto", "willkommen",
    "bun venit", "index", "main", "untitled", "coming soon", "under construction", "page not found", "not found", "just another wordpress site",
    "my blog", "my site", "my website", "website", "site", "blog", "shop", "store",
  ].map(fold),
);

/** Lower case, no accents, letters and digits only: for comparing words, never shown. */
export function fold(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * One line of text with even gaps: composed letters (NFC, so "ș" is one letter, not "s" and a mark), every kind of
 * space, tab and line break (no-break, thin, ideographic...) as one plain space, invisible characters out. Line breaks
 * and tabs become spaces before the invisible characters go, so "word\nword" stays two words.
 */
export function oneLine(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFC")
    .replace(/[\s\u{200B}\u{2060}\u{180E}]+/gu, " ")
    .replace(CONTROL, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

/** Whitespace collapsed, pictograms and control characters out, stray separators off both ends. */
export function clean(text: string | null | undefined): string {
  return oneLine((text ?? "").replace(PICTOGRAMS, " "))
    .replace(/^[\s|\-–—·•:»~,;/]+|[\s|\-–—·•:»~,;/]+$/gu, "")
    .trim();
}

/** Shortened at a word to `max` characters; null when nothing is left. Only for the customer's own words. */
function fitted(text: string | null | undefined, max: number): string | null {
  const flat = clean(text);
  if (!flat) return null;
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max + 1).replace(/\s+\S*$/u, "");
  return (cut.length >= max / 2 ? cut : flat.slice(0, max)).replace(/[\s,;:\-–—]+$/u, "") + "…";
}

/** The rule for words RepGet picks itself: no figure, no claim, nothing generic, within the length. */
export function acceptable(text: string, limits: { min: number; max: number }): boolean {
  if (text.length < limits.min || text.length > limits.max) return false;
  if (/\p{N}/u.test(text)) return false;
  if (!/\p{L}{2}/u.test(text)) return false;
  if (GENERIC.has(fold(text))) return false;
  return claimsNothing(text);
}

/** The same words as the name, or only a part of it ("Image Studio" in "Image Studio SRL"). */
function onlyTheName(text: string, name: string): boolean {
  const [t, n] = [fold(text), fold(name)];
  return t === n || n.includes(t) || (t.includes(n) && t.replace(n, "").trim().split(" ").filter((word) => word.length > 2).length === 0);
}

/** The first sentence of a text, when it is one. */
export function firstSentence(text: string | null | undefined): string {
  const flat = clean(text);
  const [first] = flat.split(/(?<=[.!?])\s+(?=\p{Lu})/u);
  return (first ?? "").trim();
}

/** A headline from the homepage: its h1, else the longest part of its title that is not the name. */
export function homepageHeadline(page: HomepageWords, name: string): string | null {
  const h1 = clean(page.h1);
  if (h1 && !onlyTheName(h1, name) && acceptable(h1, LIMITS.headline)) return h1;
  const parts = clean(page.title)
    .split(TITLE_PARTS)
    .map(clean)
    .filter((part) => part && !onlyTheName(part, name) && acceptable(part, LIMITS.headline));
  return parts.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** A line from the homepage: its description's first sentence, without a closing full stop. */
export function homepageLine(page: HomepageWords, headline: string): string | null {
  const sentence = firstSentence(page.description).replace(/\.$/u, "");
  if (!sentence || fold(sentence) === fold(headline) || fold(sentence).startsWith(fold(headline))) return null;
  return acceptable(sentence, LIMITS.line) ? sentence : null;
}

const english = (language: string | null) => !language?.trim() || /^(en|english)\b/i.test(language.trim());

export function bannerWords(input: WordsInput): WordsResult {
  const brandName = fitted(input.brandName, LIMITS.name);
  if (!brandName || !/\p{L}/u.test(brandName)) return { ok: false, reason: "no_name" };

  const customHeadline = fitted(input.custom.headline, LIMITS.headline.max);
  if (customHeadline) return { ok: true, brandName, headline: customHeadline, line: fitted(input.custom.line, LIMITS.line.max), from: "settings" };

  if (input.homepage) {
    const headline = homepageHeadline(input.homepage, brandName);
    if (headline) {
      // The customer's own line still wins over the homepage's.
      const line = fitted(input.custom.line, LIMITS.line.max) ?? homepageLine(input.homepage, headline);
      return { ok: true, brandName, headline, line, from: "homepage" };
    }
  }

  if (english(input.analysis.language)) {
    const sentence = firstSentence(input.analysis.description).replace(/\.$/u, "");
    if (sentence && !onlyTheName(sentence, brandName) && acceptable(sentence, LIMITS.headline)) {
      return { ok: true, brandName, headline: sentence, line: fitted(input.custom.line, LIMITS.line.max), from: "analysis" };
    }
  }
  return { ok: false, reason: "no_words" };
}

/** The words of a homepage's HTML: its first h1, its <title>, its meta (or og:) description. */
export function readHomepage(html: string): HomepageWords {
  const $ = load(html);
  const text = (value: string | undefined) => clean(value) || null;
  return {
    h1: text($("h1").first().text()),
    title: text($("title").first().text()),
    description: text($('meta[name="description"]').attr("content") ?? $('meta[property="og:description"]').attr("content")),
  };
}
