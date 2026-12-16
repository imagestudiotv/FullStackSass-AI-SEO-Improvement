import type { Locale } from "@/lib/i18n/config";

import { networkSearchPath } from "./links";
import { SEARCH_QUERY_MAX, searchWords } from "./shell-rules";

/**
 * Search Network's rules (16 Dec 2026 design, #search): its tabs, what its
 * address holds (?q, ?type and the tab's filters, so a search can be shared
 * and Back works), and how text is compared - without accents or capitals,
 * the same here and in the database (network-search.ts). Pure and
 * browser-safe.
 */

/** The tabs, in the design's order. */
export const SEARCH_SCOPES = ["all", "businesses", "posts", "opportunities", "growth", "polls", "services"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];
export type ResultScope = Exclude<SearchScope, "all">;

/** The tabs' filters, as the address names them. */
export const SEARCH_FILTERS = ["country", "industry", "intent", "category", "author", "format"] as const;
export type SearchFilter = (typeof SEARCH_FILTERS)[number];

/** Which filters each tab has (design nsRenderFilters). */
export const SCOPE_FILTERS: Record<SearchScope, readonly SearchFilter[]> = {
  all: [],
  businesses: ["country", "industry", "intent"],
  posts: ["author", "format"],
  opportunities: ["category"],
  growth: ["author"],
  polls: ["author"],
  services: ["author"],
};

/** What the Posts tab holds; the other kinds have their own tab. */
export const POST_FORMATS = ["post", "intro", "launch"] as const;

/** Results of each kind on "All" (design: 2, then "View all"), and on a tab before "Show more". */
export const SEARCH_PREVIEW = 2;
export const SEARCH_PAGE = 20;
export const SEARCH_MAX = 100;

export type SearchState = { q: string; scope: SearchScope; filters: Partial<Record<SearchFilter, string>>; limit: number };

export type SearchParams = { q?: string; type?: string; limit?: string } & Partial<Record<SearchFilter, string>>;

/** One value of a query parameter (a repeated one arrives as a list). */
function one(value: unknown, max: number): string {
  return String((Array.isArray(value) ? value[0] : value) ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function readSearch(params: SearchParams): SearchState {
  const type = one(params.type, 20);
  const scope = (SEARCH_SCOPES as readonly string[]).includes(type) ? (type as SearchScope) : "all";
  const filters: SearchState["filters"] = {};
  for (const name of SCOPE_FILTERS[scope]) {
    const value = one(params[name], 60);
    if (value) filters[name] = value;
  }
  const limit = Math.min(SEARCH_MAX, Math.max(SEARCH_PAGE, Number.parseInt(one(params.limit, 4), 10) || SEARCH_PAGE));
  return { q: one(params.q, SEARCH_QUERY_MAX), scope, filters, limit };
}

/** The address of a search. Another tab starts without the old tab's filters. */
export function searchHref(locale: Locale, state: Partial<SearchState>): string {
  const scope = state.scope ?? "all";
  const filters: Record<string, string | undefined> = {};
  for (const name of SCOPE_FILTERS[scope]) filters[name] = state.filters?.[name] || undefined;
  return networkSearchPath(locale, {
    q: state.q?.trim() || undefined,
    type: scope === "all" ? undefined : scope,
    ...filters,
    limit: state.limit && state.limit > SEARCH_PAGE ? Math.min(SEARCH_MAX, state.limit) : undefined,
  });
}

/** Letters with a mark and the plain letter each is compared as. One for one, so a place in the folded text is the same place in the text. */
const FOLDED: Record<string, string> = {
  a: "àáâãäåāăą",
  c: "çćč",
  d: "ďđ",
  e: "èéêëēęě",
  g: "ğ",
  i: "ìíîïī",
  l: "ł",
  n: "ñńň",
  o: "òóôõöøő",
  r: "ř",
  s: "śšșşß",
  t: "ťțţ",
  u: "ùúûüūůű",
  y: "ýÿ",
  z: "źžż",
};

const pairs = Object.entries(FOLDED).flatMap(([plain, marked]) =>
  // Capitals too: a database in the C locale lowers only A-Z.
  [...marked].flatMap((letter) => [letter, letter.toUpperCase()].filter((form) => form.length === 1).map((form) => [form, plain] as const)),
);
const MAP = new Map(pairs);

/** The two lists for the database's translate(). */
export const FOLD_FROM = [...MAP.keys()].join("");
export const FOLD_TO = [...MAP.values()].join("");

export function fold(text: string | null | undefined): string {
  let out = "";
  for (const letter of String(text ?? "").split("")) {
    const plain = MAP.get(letter) ?? letter.toLowerCase();
    out += plain.length === 1 ? plain : letter;
  }
  return out;
}

/** The query's words as they are compared: lower case, no accents, at most 6. */
export function foldedWords(q: string): string[] {
  return [...new Set(searchWords(q).map(fold))];
}

/** The text cut in pieces, the ones that match a word marked (design nsEmphasis; every one is drawn as text, never as markup). */
export function matchParts(text: string, words: readonly string[]): { text: string; match: boolean }[] {
  if (words.length === 0 || !text) return text ? [{ text, match: false }] : [];
  const folded = fold(text);
  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    if (!word) continue;
    for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) marked.fill(true, at, at + word.length);
  }
  const parts: { text: string; match: boolean }[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const last = parts.at(-1);
    if (last && last.match === marked[i]) last.text += text[i];
    else parts.push({ text: text[i], match: marked[i] });
  }
  return parts;
}

/** Design nsClip: one paragraph, at most `max` characters, cut at a word. */
export function clip(text: string | null | undefined, max = 190): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).replace(/\s+\S*$/, "")}…` : clean;
}
