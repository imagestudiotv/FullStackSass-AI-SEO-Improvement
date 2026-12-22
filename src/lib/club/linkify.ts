/**
 * Clickable links in post and comment text (Daniel, 12 Dec 2026: "the link
 * is not clickable"). Pure and browser-safe: components/network/post-text.tsx
 * draws the pieces, lib/club/post-rules.ts previewCut keeps "See more" from
 * cutting a link in two.
 *
 * Found: http(s) addresses, "www." addresses, and bare domains on a common
 * ending (imagestudio.com, x.com/path) - a short list, so "Node.js" or
 * "e.g." stay words. Never another scheme (no javascript:, mailto:, data:):
 * a bare domain gets https://. Punctuation that ends a sentence (".", ",",
 * "!", "?", ":", ";", quotes, an unmatched ")" or "]") is left outside the
 * link. An e-mail address is not a link. #hashtags are found in the text
 * between links only, so "https://x.com/#part" stays one link. An
 * @mention token (mention-rules.ts, 22 Dec 2026) is one piece of its own:
 * nothing inside it becomes a link or a hashtag.
 */

import { mentionPieces } from "./mention-rules";

/** A #hashtag (group 1: what comes before it, group 2: the topic), as the design reads them. */
export const HASHTAG = /(^|[^\p{L}\p{N}_])#([\p{L}\p{N}_-]{1,30})/gu;

/** Endings a bare domain (no scheme, no www.) may have to become a link. */
const BARE_TLDS = [
  "com", "net", "org", "io", "co", "ai", "app", "dev", "me", "tv", "info", "biz", "eu", "uk", "us", "ca", "au", "nz", "de", "fr", "it", "es",
  "ro", "md", "nl", "be", "ch", "at", "pt", "pl", "se", "no", "dk", "fi", "ie", "gr", "cz", "hu", "bg", "hr", "si", "sk", "lt", "lv", "ee",
  "ua", "in", "br", "mx", "ar", "cl", "jp", "kr", "sg", "za", "ae", "xyz", "online", "site", "store", "shop", "blog", "agency", "studio",
  "tech", "cloud", "digital", "design", "media", "news", "social", "art", "photo", "photography", "global", "world", "life", "live", "page",
  "link", "gg", "ly", "fm", "events", "travel", "film", "video", "music", "academy", "consulting", "marketing", "solutions", "services",
];

const LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const TAIL = "(?:[/?#][^\\s<>\"'`]*)?";
/** Group 1: what comes before (start, or a character a link may follow); group 2: the link as written. */
const LINK = new RegExp(
  `(^|[^\\p{L}\\p{N}_@./-])(https?:\\/\\/[^\\s<>"'\`]+|www\\.(?:${LABEL}\\.)+[a-z]{2,24}${TAIL}|(?:${LABEL}\\.)+(?:${BARE_TLDS.join("|")})(?![\\p{L}\\p{N}_-])${TAIL})`,
  "giu",
);

const TRAILING = /[.,;:!?'"”’»…)\]}>*]$/;

/** The link without the punctuation that ends the sentence around it. */
export function trimLink(raw: string): string {
  let url = raw;
  while (url && TRAILING.test(url)) {
    const last = url[url.length - 1];
    if (last === ")" && count(url, "(") >= count(url, ")")) break;
    if (last === "]" && count(url, "[") >= count(url, "]")) break;
    url = url.slice(0, -1);
  }
  return url;
}

function count(text: string, char: string): number {
  let n = 0;
  for (const c of text) if (c === char) n++;
  return n;
}

/** The address a written link opens: http(s) only, https:// added to a bare domain; null when it is not a usable web address. */
export function linkHref(written: string): string | null {
  const value = written.trim();
  if (!value) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : /^[a-z][a-z0-9+.-]*:/i.test(value) ? null : `https://${value}`;
  if (!withScheme) return null;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export type LinkRange = { start: number; end: number; text: string; href: string };

/** Every link in a text, in order: where it starts and ends (end exclusive), as written and its address. */
export function findLinks(text: string): LinkRange[] {
  const out: LinkRange[] = [];
  const source = String(text ?? "");
  for (const match of source.matchAll(LINK)) {
    const start = (match.index ?? 0) + match[1].length;
    const written = trimLink(match[2]);
    const href = linkHref(written);
    if (!href || written.length < 4) continue;
    out.push({ start, end: start + written.length, text: written, href });
  }
  return out;
}

export type TextPiece = { kind: "text"; text: string } | { kind: "link"; text: string; href: string } | { kind: "tag"; text: string; topic: string } | { kind: "mention"; text: string; id: string };

/** A text as plain pieces, @mentions, links and #hashtags (hashtags only outside links). */
export function textPieces(text: string): TextPiece[] {
  return mentionPieces(String(text ?? "")).flatMap((piece) => (piece.kind === "mention" ? [{ kind: "mention" as const, text: piece.name, id: piece.id }] : linkPieces(piece.text)));
}

function linkPieces(source: string): TextPiece[] {
  const pieces: TextPiece[] = [];
  const plain = (chunk: string) => {
    let at = 0;
    for (const match of chunk.matchAll(HASHTAG)) {
      const start = (match.index ?? 0) + match[1].length;
      if (start > at) pieces.push({ kind: "text", text: chunk.slice(at, start) });
      pieces.push({ kind: "tag", text: `#${match[2]}`, topic: match[2] });
      at = start + match[2].length + 1;
    }
    if (at < chunk.length) pieces.push({ kind: "text", text: chunk.slice(at) });
  };
  let at = 0;
  for (const link of findLinks(source)) {
    if (link.start > at) plain(source.slice(at, link.start));
    pieces.push({ kind: "link", text: link.text, href: link.href });
    at = link.end;
  }
  if (at < source.length) plain(source.slice(at));
  return pieces;
}

/** The rel of a link a member wrote in a post or a comment. */
export const POST_TEXT_LINK_REL = "nofollow ugc noopener noreferrer";
