import { PLATFORMS, type SocialPlatform } from "./platforms";

/**
 * What keeps the customer's accounts from being banned (client, 2026-10-27:
 * "study the best ways for make it working without bann the accounts").
 *
 * Every draft the model writes is checked here, in code, before it is shown
 * or published - a prompt is a request, not a guarantee:
 *  - THE WARM-UP: a new account's first WARMUP_DAYS days have no links and
 *    no product or brand names - a new account that promotes is the classic
 *    spam pattern;
 *  - AFTER IT: at most one link, only to the customer's own website, and
 *    only in some own posts (LINK_EVERY), never in every one;
 *  - the platform's length limit;
 *  - never the same text twice (isRepeat), nor the same idea twice while
 *    the first still waits (isSimilar);
 *  - never broken model output: JSON fragments or a garbled ending
 *    (looksCorrupt);
 *  - A REPLY THAT MENTIONS THE BUSINESS SAYS IT IS THE WRITER'S OWN
 *    (replyText). Quora asks writers to disclose an affiliation and Bluesky
 *    bans undisclosed commercial content (checked 2026-10-28).
 * The rest of the safeguards are in how posting happens: one own post a day
 * per account (OWN_POSTS_PER_ACCOUNT), at an uneven time (postingTime),
 * each article image pinned once (lib/social/suggest.ts), replies always
 * posted by the customer, and automatic posting paused after a refusal
 * (lib/social/publish.ts).
 */

/** Own posts RepGet suggests per account per day. */
export const OWN_POSTS_PER_ACCOUNT = 1;

/** After the warm-up, a link goes in one own post out of this many. */
export const LINK_EVERY = 3;

const URL_PATTERN = /\bhttps?:\/\/[^\s<>()]+|\bwww\.[^\s<>()]+/gi;
/** A bare domain such as "example.com" or "shop.example.co.uk". */
const DOMAIN_PATTERN = /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|co|ai|app|dev|shop|store|info|biz|eu|uk|de|fr|it|es|ie|nl|us|ca|au)\b/gi;

/** Every link or bare domain in a text. */
export function linksIn(text: string): string[] {
  return [...(text.match(URL_PATTERN) ?? []), ...(text.replace(URL_PATTERN, " ").match(DOMAIN_PATTERN) ?? [])];
}

function hostOf(link: string): string | null {
  try {
    return new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Whether a link points at the website itself (or one of its subdomains). */
export function isOwnLink(link: string, domain: string): boolean {
  const host = hostOf(link);
  const own = domain.toLowerCase().replace(/^www\./, "");
  return host !== null && (host === own || host.endsWith(`.${own}`));
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Whether a text names the business: its brand name, or its domain's name
 * ("imagestudio" for imagestudio.io), as a whole word. Names shorter than 3
 * letters are not checked - they match ordinary words.
 */
export function namesBrand(text: string, brand: { brandName?: string | null; domain: string }): boolean {
  const names = [
    brand.brandName?.trim(),
    brand.domain.toLowerCase().replace(/^www\./, "").split(".")[0],
  ].filter((name): name is string => Boolean(name && name.length >= 3));
  return names.some((name) => {
    // Spaces in the name may be written as nothing, a hyphen or a space ("Image Studio", "ImageStudio").
    const flexible = escape(name).replace(/\\?\s+/g, "[\\s-]?");
    return new RegExp(`(^|[^\\p{L}\\p{N}])${flexible}($|[^\\p{L}\\p{N}])`, "iu").test(text);
  });
}

export type DraftCheck = { ok: true } | { ok: false; reason: string };

/**
 * Whether a draft may be suggested. `warmup` is the account's; `link` is the
 * one link a post may carry outside its text (a Pin's, a Bluesky card's).
 */
export function checkDraft(
  draft: { platform: SocialPlatform; title?: string | null; body: string; link?: string | null },
  context: { warmup: boolean; brandName?: string | null; domain: string },
): DraftCheck {
  const spec = PLATFORMS[draft.platform];
  const text = `${draft.title ?? ""}\n${draft.body}`;
  if (!draft.body.trim()) return { ok: false, reason: "empty" };
  if (draft.body.length > spec.maxLength) return { ok: false, reason: "too long" };
  if (draft.title && spec.titleMax && draft.title.length > spec.titleMax) return { ok: false, reason: "title too long" };

  // The website's own domain counts as a link however it is written - "shop.example" has no
  // TLD the pattern knows, but on the platform it is still the business's address.
  const own = context.domain.toLowerCase().replace(/^www\./, "");
  const found = linksIn(text);
  const bareOwn = own.length > 0 && text.toLowerCase().includes(own) && !found.some((link) => link.toLowerCase().includes(own));
  const links = [...found, ...(bareOwn ? [own] : []), ...(draft.link ? [draft.link] : [])];
  if (context.warmup) {
    if (links.length > 0) return { ok: false, reason: "link during the warm-up" };
    if (namesBrand(text, context)) return { ok: false, reason: "brand name during the warm-up" };
    return { ok: true };
  }
  if (links.length > 1) return { ok: false, reason: "more than one link" };
  if (links.some((link) => !isOwnLink(link, context.domain))) return { ok: false, reason: "link to another website" };
  return { ok: true };
}

/** The longest disclosure sentence a reply may end with. */
export const DISCLOSURE_MAX = 160;

/**
 * A reply's final text, or null when it must be dropped.
 *
 * The business's name may appear ONLY in `disclosure`: one short sentence the
 * model writes in the reply's own language ("Disclosure: I run Image
 * Studio."), which RepGet adds at the end. That makes the rule checkable in
 * code whatever the language: a body that names the business is dropped, and
 * a disclosure must name it, carry no link and stay short. Whether the body
 * still fits the platform is checkDraft's job, on the joined text.
 */
export function replyText(
  body: string,
  disclosure: string | null | undefined,
  brand: { brandName?: string | null; domain: string },
): string | null {
  if (namesBrand(body, brand)) return null;
  const note = disclosure?.trim();
  if (!note) return body;
  if (note.length > DISCLOSURE_MAX || !namesBrand(note, brand) || linksIn(note).length > 0) return null;
  return `${body}\n\n${note}`;
}

/** Text compared without case, spacing or punctuation. */
function normalised(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** Whether a text repeats one already posted or suggested (exactly, or with only spacing and punctuation changed). */
export function isRepeat(text: string, earlier: string[]): boolean {
  const own = normalised(text);
  return earlier.some((other) => normalised(other) === own);
}

/** Words that say nothing about a post's idea, left out when comparing two (isSimilar). */
const STOP_WORDS = new Set(
  (
    "the and for are but not you your yours with this that these those from have has had was were will would " +
    "can could should what when where which who whom why how all any some more most much many very just " +
    "than then them they their there here its into onto over under about also only even such our ours " +
    "out off one two get got does did doing done been being because while whos ive youre dont isnt"
  ).split(" "),
);

/** A text's content words: lower case, 3 letters or more, no stop words, a plural "s" dropped. */
function contentWords(text: string): Set<string> {
  const words = normalised(text.replace(/[’']/g, "")).split(" ");
  return new Set(
    words
      .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
      .map((word) => (word.length > 4 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word)),
  );
}

/**
 * How alike two drafts must be to count as the same idea: the share of
 * content words they have in common (Jaccard). 0.6 catches the same post
 * reworded - a word or two swapped, added or dropped - while two different
 * ideas on the same topic (two lighting tips for portraits) share well under
 * half their words and both pass. Tuned on the cases in platforms.test.ts.
 */
export const SIMILAR_THRESHOLD = 0.6;

/**
 * Whether two drafts say the same thing in nearly the same words - the
 * same idea suggested twice, which isRepeat (exact text only) misses. A
 * text of fewer than 3 content words is compared exactly instead: on so few
 * words one in common is already a large share.
 */
export function isSimilar(a: string, b: string, threshold = SIMILAR_THRESHOLD): boolean {
  const left = contentWords(a);
  const right = contentWords(b);
  if (left.size < 3 || right.size < 3) return normalised(a) === normalised(b);
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / (left.size + right.size - shared) >= threshold;
}

/**
 * Abbreviations and short forms with dots inside that are normal text, not
 * a garbled ending (looksCorrupt). Compared in lower case without the final
 * dot.
 */
const DOTTED_WORDS = new Set([
  "e.g", "i.e", "u.s", "u.s.a", "u.k", "e.u", "a.m", "p.m", "a.k.a", "ph.d", "b.sc", "m.sc", "b.a", "m.a",
  "n.b", "p.s", "d.c", "r.i.p", "w.r.t", "q.e.d", "d.i.y",
  // German, French, Spanish, Italian.
  "z.b", "d.h", "u.a", "u.u", "o.ä", "v.a", "s.o", "i.d.r", "s.v.p", "p.ej", "c.a",
]);
/** File types and names written after a dot ("Next.js", "README.md"), not fragments. */
const DOTTED_ENDINGS = new Set([
  "js", "ts", "jsx", "tsx", "md", "net", "io", "py", "rb", "php", "css", "html", "htm", "json", "yml", "yaml",
  "txt", "pdf", "csv", "doc", "xls", "ppt", "png", "jpg", "jpeg", "gif", "svg", "mp3", "mp4", "mov", "zip",
  "exe", "app", "com", "org", "sh", "go", "rs", "cpp", "ai", "co", "uk", "us", "eu", "de", "fr", "it", "es",
]);

/**
 * Whether one word, with its outer punctuation removed, is a run of short
 * fragments joined by dots ("in.g", "quality.y.ewwer") - what a model's
 * output looks like when it breaks down near the end - rather than an
 * abbreviation, initials, a number, a version, a link or a file name.
 */
function isGarbledWord(word: string): boolean {
  const core = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  if (!/\p{L}\.\p{L}/u.test(core)) return false;
  // Numbers, versions, times, links, addresses and paths are not prose.
  if (/[\p{N}@/:\\_]/u.test(core) || linksIn(core).length > 0) return false;
  const lower = core.toLowerCase();
  if (DOTTED_WORDS.has(lower)) return false;
  const pieces = core.split(".").filter(Boolean);
  // Initials and acronyms: "J.R.R", "F.A.Q", "EE.UU", "ASP.NET".
  if (pieces.every((piece) => /^\p{Lu}{1,3}$/u.test(piece))) return false;
  // A name with a file type or domain ending: "Next.js", "ASP.NET", "Booking.com".
  if (pieces.length === 2 && DOTTED_ENDINGS.has(pieces[1].toLowerCase()) && pieces[0].length >= 2) return false;
  return pieces.some((piece) => piece.length <= 3);
}

/** How far from the end a garbled ending is looked for, in words. */
const GARBLED_TAIL_WORDS = 8;

/**
 * Whether a draft the model wrote is broken rather than text - dropped before
 * it is saved, with no second paid call (the writer's output is
 * schema-checked and complete, so the damage is inside valid strings):
 *  - JSON from the reply itself ('"}, {', '{"body":', an escaped quote),
 *    outside any `code` span a reply may legitimately quote;
 *  - a garbled ending - "...without losing quality.y.ewwer the edit for
 *    in.g." - where the last words are runs of 1-3 letter fragments joined
 *    by dots: two such words among the last GARBLED_TAIL_WORDS, or the very
 *    last word. "e.g.", "i.e.", "U.S.", initials, numbers and versions,
 *    links and file names ("Next.js") are not counted.
 */
export function looksCorrupt(text: string): boolean {
  // A short code snippet in backticks may hold braces and quotes on purpose.
  const prose = text.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]{1,200}`/g, " ");
  if (/"\s*\}|\{\s*"|\}\s*,\s*\{|\[\s*\{|\\"/.test(prose)) return true;
  if (/"[A-Za-z_][\w-]{0,39}"\s*:\s*["{[\d]/.test(prose)) return true;
  // An escaped character left from the JSON: "\u00e9", or "\n" before another, a space, a capital or the end.
  if (/\\u[0-9a-fA-F]{4}|\\n(?=\\n|[\s\p{Lu}]|$)/u.test(prose)) return true;

  // Hyphens and dashes split words too: "U.S.-based" is "U.S." and "based".
  const words = prose.trim().split(/[\s\u2013\u2014-]+/).filter(Boolean);
  const tail = words.slice(-GARBLED_TAIL_WORDS);
  if (tail.length === 0) return false;
  if (isGarbledWord(tail[tail.length - 1])) return true;
  return tail.filter(isGarbledWord).length >= 2;
}

/** Whether this own post may carry a link: after the warm-up, in one post out of LINK_EVERY. */
export function mayLink(warmup: boolean, ownPostsSinceLastLink: number): boolean {
  return !warmup && ownPostsSinceLastLink >= LINK_EVERY - 1;
}

/**
 * When an own post is published: between 3 and 9 hours after it was written
 * (the daily run is at 07:00 UTC, so 10:00 to 16:00 UTC), at an uneven
 * minute - automation that posts at exactly the same time every day is easy
 * for a platform to spot. `random` is a number in [0, 1).
 */
export function postingTime(writtenAt: Date, random: number): Date {
  const minutes = 180 + Math.floor(random * 360);
  return new Date(writtenAt.getTime() + minutes * 60_000);
}
