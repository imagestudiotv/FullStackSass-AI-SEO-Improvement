import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import type { ExcludedSeller, SellerContext } from "@/lib/articles/guard-types";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { hostRole, sellersNamedIn } from "@/lib/articles/source-policy";
import { writingEvidence } from "@/lib/articles/writing-evidence";
import type { ResearchBrief, ResearchSource } from "@/lib/articles/research-types";

/**
 * The fixed parts of an article that are not body sections, from Daniel's
 * benchmark article (2026-11-30, review-reports/2026-11-30/reference-article):
 *
 *   short intro -> TL;DR -> contents list -> body sections (map card and
 *   graphic somewhere in the middle) -> FAQ -> END BLOCKS -> "Powered by"
 *
 * - The TL;DR is written by the writer (lib/articles/structure-rules.ts asks
 *   for it under tldrLabel) and only tidied here (applyTldr): marked with its
 *   id, moved to right after the intro, at most five points; the contents
 *   list (lib/articles/toc.ts) goes after it and never lists it.
 * - The end blocks are built in code, never by the writer: they are lists of
 *   real addresses (the outside pages the article cites, the website's own
 *   published articles), which a model would invent.
 *
 * INSERTION POINT FOR PART E (map card, contact card, branded graphic):
 *  - appendEndBlocks(html, blocks): every end block, in END_BLOCK_ORDER
 *    whatever order they are passed in. The contact card goes in as
 *    { kind: "contactCard", html } and lands after the FAQ, before Sources.
 *    Its html must START with a heading carrying BLOCK_IDS.contactCard (the
 *    sanitizer keeps ids on headings only), so a second run replaces it
 *    instead of adding another.
 *  - insertMidArticle(html, blockHtml, { faq }): a block in the middle of
 *    the body sections - for the map card, or the graphic when it is not
 *    placed as a body picture. Never inside the TL;DR, the FAQ or the end.
 *  Called from the "add-internal-links" step of generate-article.ts, after
 *  the links pass (which would unwrap the Sources links: outside-links.ts).
 *
 * Pure: no database, no network. The Recommended list's articles are found
 * in lib/articles/recommended.ts.
 */

/** Ids of the blocks, on their heading. Prefixed so a writer's own "Sources" heading (id "sources") is never taken for one. */
export const BLOCK_IDS = {
  tldr: "article-tldr",
  contactCard: "article-contact",
  sources: "article-sources",
  recommended: "article-recommended",
} as const;

/** Headings that are not sections of the article: never in the contents list. */
export const NON_SECTION_IDS: ReadonlySet<string> = new Set(Object.values(BLOCK_IDS));

/** The end blocks, in the order they appear after the FAQ. */
export const END_BLOCK_ORDER = ["contactCard", "sources", "recommended"] as const;
export type EndBlockKind = (typeof END_BLOCK_ORDER)[number];
/** One end block: its kind and its HTML, starting with a heading that carries BLOCK_IDS[kind]. */
export type EndBlock = { kind: EndBlockKind; html: string };

/* ------------------------------------------------------------------------ */
/* Languages                                                                */
/* ------------------------------------------------------------------------ */

const BY_NAME: Record<string, string> = {
  english: "en",
  spanish: "es",
  french: "fr",
  italian: "it",
  german: "de",
  portuguese: "pt",
  dutch: "nl",
  romanian: "ro",
};

/** "it" for "Italian", "it" or "it-IT"; "en" when unknown. */
function languageKey(language: string | null | undefined): string {
  const value = (language ?? "").trim().toLowerCase();
  return BY_NAME[value] ?? value.slice(0, 2);
}

function labelFor(labels: Record<string, string>, language: string | null | undefined): string {
  return labels[languageKey(language)] ?? labels.en;
}

const TLDR_LABELS: Record<string, string> = {
  en: "TL;DR",
  es: "En resumen",
  fr: "En bref",
  it: "In breve",
  de: "Kurz gesagt",
  pt: "Em resumo",
  nl: "In het kort",
  ro: "Pe scurt",
};
const SOURCES_LABELS: Record<string, string> = {
  en: "Sources",
  es: "Fuentes",
  fr: "Sources",
  it: "Fonti",
  de: "Quellen",
  pt: "Fontes",
  nl: "Bronnen",
  ro: "Surse",
};
const RECOMMENDED_LABELS: Record<string, string> = {
  en: "Recommended",
  es: "Artículos recomendados",
  fr: "Articles recommandés",
  it: "Articoli consigliati",
  de: "Empfohlene Artikel",
  pt: "Artigos recomendados",
  nl: "Aanbevolen artikelen",
  ro: "Articole recomandate",
};

/** The TL;DR heading in the article's language. */
export function tldrLabel(language: string | null | undefined): string {
  return labelFor(TLDR_LABELS, language);
}

export function sourcesLabel(language: string | null | undefined): string {
  return labelFor(SOURCES_LABELS, language);
}

export function recommendedLabel(language: string | null | undefined): string {
  return labelFor(RECOMMENDED_LABELS, language);
}

const fold = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s:.!-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
const TLDR_TEXTS = new Set([...Object.values(TLDR_LABELS).map(fold), "tl;dr", "tldr", "tl; dr", "tl,dr"]);

/** A heading that is the TL;DR: one of its labels, in any language we write, or "TL;DR" itself. */
export function isTldrHeading(text: string): boolean {
  return TLDR_TEXTS.has(fold(text));
}

/* ------------------------------------------------------------------------ */
/* TL;DR                                                                    */
/* ------------------------------------------------------------------------ */

type Api = cheerio.CheerioAPI;

/** At most this many points: the benchmark has five. */
const MAX_TLDR_POINTS = 5;

/** The TL;DR heading the writer wrote (or one already marked), or null. */
function findTldr($: Api): Element | null {
  const marked = $(`h2#${BLOCK_IDS.tldr}`).first();
  if (marked.length) return marked[0] as Element;
  return ($("h2").toArray().find((heading) => isTldrHeading($(heading).text())) as Element | undefined) ?? null;
}

/** The heading and everything up to the next H2: one section. */
function sectionNodes($: Api, heading: Element) {
  const nodes = [heading];
  let next = $(heading).next();
  while (next.length && !next.is("h2")) {
    nodes.push(next[0] as Element);
    next = next.next();
  }
  return nodes;
}

/**
 * The writer's TL;DR, tidied. On: marked with BLOCK_IDS.tldr and its label,
 * moved to right before the first other H2 (after the intro) when the
 * writer put it elsewhere, trimmed to MAX_TLDR_POINTS; when the writer wrote
 * none, nothing is invented. Off: a TL;DR the writer wrote anyway is removed.
 * Deterministic and idempotent.
 */
export function applyTldr(html: string, options: { enabled: boolean; language?: string | null }): string {
  const $ = cheerio.load(html, null, false);
  const heading = findTldr($);
  if (!heading) return html;
  const nodes = sectionNodes($, heading);
  if (!options.enabled) {
    for (const node of nodes) $(node).remove();
    return sanitizeHtml($.html());
  }

  $(heading).attr("id", BLOCK_IDS.tldr).text(tldrLabel(options.language));
  const list = nodes.slice(1).find((node) => node.name === "ul" || node.name === "ol");
  if (list) $(list).children("li").slice(MAX_TLDR_POINTS).remove();

  // Not the first H2: a section came before it, so it moves to before the first one (document order).
  const first = $("h2").toArray()[0];
  if (first && first !== heading) {
    for (const node of nodes) $(first).before(node);
  }
  return sanitizeHtml($.html());
}

/**
 * The TL;DR a full rewrite dropped, put back (18 Dec 2026: the length,
 * format and evidence corrections rewrite the whole article, and two articles
 * lost the TL;DR the writer had added). When `before` has a TL;DR section and
 * `after` has none, the before-section goes back right before the first H2 of
 * `after` (after its intro), or at its end when it has no H2. Off, `after`
 * with a TL;DR of its own, or `before` without one: `after` unchanged.
 * Deterministic, no AI, idempotent.
 */
export function keepTldr(before: string, after: string, options: { enabled: boolean }): string {
  if (!options.enabled) return after;
  const was = cheerio.load(before, null, false);
  const heading = findTldr(was);
  if (!heading) return after;
  const $ = cheerio.load(after, null, false);
  if (findTldr($)) return after;
  const section = sectionNodes(was, heading)
    .map((node) => was.html(node))
    .join("");
  const first = $("h2").first();
  if (first.length) first.before(section);
  else $.root().append(section);
  return sanitizeHtml($.html());
}

/* ------------------------------------------------------------------------ */
/* End blocks                                                               */
/* ------------------------------------------------------------------------ */

const END_IDS: ReadonlySet<string> = new Set(END_BLOCK_ORDER.map((kind) => BLOCK_IDS[kind]));

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Removes every end block already in the article: from its marked heading to the next H2 or end block. */
function removeEndBlocks($: Api) {
  for (const id of END_IDS) {
    const start = $(`#${id}`).first();
    if (!start.length) continue;
    let next = start.next();
    start.remove();
    while (next.length && !next.is("h2") && !END_IDS.has(next.attr("id") ?? "")) {
      const after = next.next();
      next.remove();
      next = after;
    }
  }
}

/**
 * THE END OF THE ARTICLE: the given blocks after everything the writer wrote
 * (the FAQ is the writer's last section), in END_BLOCK_ORDER - contact card,
 * Sources, Recommended - whatever order they come in. Blocks already there
 * from an earlier run are replaced, so running it twice adds nothing. The
 * "Powered by RepGet" line comes after all of them, added at delivery
 * (lib/articles/delivery.ts). No blocks and none there: the html unchanged.
 */
export function appendEndBlocks(html: string, blocks: readonly (EndBlock | null | undefined)[], options: { siteHosts?: ReadonlySet<string> } = {}): string {
  const $ = cheerio.load(html, null, false);
  const hadBlocks = [...END_IDS].some((id) => $(`#${id}`).length > 0);
  const given = blocks.filter((block): block is EndBlock => Boolean(block?.html.trim()));
  if (!hadBlocks && given.length === 0) return html;
  removeEndBlocks($);
  const ordered = END_BLOCK_ORDER.flatMap((kind) => given.filter((block) => block.kind === kind));
  const body = $.html().trim();
  return sanitizeHtml([body, ...ordered.map((block) => block.html)].join("\n"), { siteHosts: options.siteHosts });
}

/**
 * The addresses linked in one end block of an article, for a pass that
 * removes outside links (a translation, lib/articles/translations.ts) and
 * must keep the Sources list's.
 */
export function endBlockLinks(html: string, kind: EndBlockKind): string[] {
  const $ = cheerio.load(html, null, false);
  const start = $(`#${BLOCK_IDS[kind]}`).first();
  if (!start.length) return [];
  const links: string[] = [];
  for (let next = start.next(); next.length && !next.is("h2") && !END_IDS.has(next.attr("id") ?? ""); next = next.next()) {
    next.find("a[href]").each((_, link) => {
      links.push($(link).attr("href") as string);
    });
  }
  return links;
}

/**
 * The addresses linked inside the article's designed blocks - every
 * [data-repget-block] root: the map card's "Get directions" (Google Maps),
 * the contact card's mailto: and tel:, a customer's own HTML block - for a
 * pass that removes outside links (a translation, lib/articles/
 * translations.ts) and must keep these: the translator changes only their
 * visible words, never their addresses.
 */
export function designedBlockLinks(html: string): string[] {
  const $ = cheerio.load(html, null, false);
  return $("[data-repget-block] a[href]")
    .toArray()
    .map((link) => $(link).attr("href") as string);
}

/**
 * A block in the middle of the article's body sections (part E: the map
 * card, or the graphic): before the H2 halfway through them, so it follows a
 * whole section. Never before the TL;DR, inside the FAQ (the last H2 when
 * `faq`) or among the end blocks. With fewer than two body sections, after
 * the last body section instead.
 */
export function insertMidArticle(html: string, blockHtml: string, options: { faq: boolean; siteHosts?: ReadonlySet<string> }): string {
  if (!blockHtml.trim()) return html;
  const $ = cheerio.load(html, null, false);
  const sections = $("h2")
    .toArray()
    .filter((h2) => !NON_SECTION_IDS.has($(h2).attr("id") ?? ""));
  const body = options.faq ? sections.slice(0, -1) : sections;
  const tail = options.faq ? sections[sections.length - 1] : $(`#${[...END_IDS].join(", #")}`).first()[0];
  if (body.length >= 2) $(body[Math.floor(body.length / 2)]).before(blockHtml);
  else if (tail) $(tail).before(blockHtml);
  else $.root().append(blockHtml);
  return sanitizeHtml($.html(), { siteHosts: options.siteHosts });
}

/* ------------------------------------------------------------------------ */
/* Sources                                                                  */
/* ------------------------------------------------------------------------ */

/** A cited outside page as the Sources list shows it: "Title, Publisher". */
export type SourceLink = { url: string; title: string; publisher: string };

/** The site name most page titles end with: "Executive travel itinerary checklist | Navan". */
const TITLE_SUFFIX = /^(.*\S)\s+[|–—·•-]\s+([^|–—·•]{2,60})$/;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** The page's own title and its publisher: the title's site-name suffix, else the address's host. */
export function sourceLink(source: Pick<ResearchSource, "url" | "title">): SourceLink {
  const title = source.title.replace(/\s+/g, " ").trim();
  const split = TITLE_SUFFIX.exec(title);
  const host = hostOf(source.url);
  if (split && split[1].length >= 8) return { url: source.url, title: split[1].trim(), publisher: split[2].trim() };
  return { url: source.url, title: title || host, publisher: host };
}

const plainText = (html: string) => cheerio.load(`<div>${html}</div>`)("div").text();
const letters = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, "");

/** True when `name` appears in `text` as whole words (case and accents ignored). */
function namedIn(text: string, name: string): boolean {
  const wanted = fold(name);
  if ([...wanted].length < 3) return false;
  const escaped = wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "u").test(fold(text));
}

/**
 * The customer with the sellers research refused added to its competitors, for
 * judging an address (source-policy.ts hostRole). By host only: a marketplace
 * that came up in a search condemns nobody's page on it.
 */
export function withExcludedSellers(seller: SellerContext, excluded: readonly ExcludedSeller[]): SellerContext {
  return { ...seller, competitors: [...seller.competitors, ...excluded.map(({ host }) => ({ name: null, host }))] };
}

/** Nobody's context: for refusing the excluded sellers when the customer's own is not given. */
const NO_SELLER: SellerContext = {
  ownNames: [], ownHosts: [], industry: null, services: [], country: null, language: null, area: null, places: [],
  servesWidely: false, competitors: [], allowedCompetitors: [],
};

/**
 * The outside pages the article ACTUALLY cites, in the order of the
 * research: only sources the writer was given as evidence (an evidence card
 * with a checked quotation, lib/articles/writing-evidence.ts), and of those
 * only the ones the finished text names - by publisher, page title, domain
 * or the domain's name ("Reed & Mackay" for reedmackay.com). The writer is
 * told to name each source it uses in plain text, next to the claim
 * (generate.ts, writing-evidence.ts); a source it never names was not used.
 * No research, or research that was not ready: none.
 *
 * With `seller` or `excluded` (the safer article writer), never a competitor:
 * neither its own address nor a page whose title or publisher names it, since
 * the list would print that name. Without them the list is as it always was.
 */
export function citedSources(
  html: string,
  research: ResearchBrief | null | undefined,
  options: { seller?: SellerContext; excluded?: ExcludedSeller[] } = {},
): SourceLink[] {
  if (!research || research.status !== "ready" || !html) return [];
  const given = new Set(writingEvidence(research).evidence.map((card) => card.sourceId));
  const text = plainText(html);
  const compact = letters(text);
  const seen = new Set<string>();
  const cited: SourceLink[] = [];
  const guarded = options.seller !== undefined || options.excluded !== undefined;
  const excluded = options.excluded ?? [];
  const rivals = withExcludedSellers(options.seller ?? NO_SELLER, excluded);
  for (const source of research.sources) {
    if (!given.has(source.id) || seen.has(source.url)) continue;
    const link = sourceLink(source);
    if (guarded && (hostRole(source.url, rivals) === "competitor" || sellersNamedIn(`${link.title} | ${link.publisher}`, options.seller ?? NO_SELLER, excluded).length > 0)) continue;
    const host = hostOf(source.url);
    const label = host.split(".").slice(0, -1).filter((part) => part !== "www").join("");
    const named =
      namedIn(text, link.publisher) ||
      ([...link.title].length >= 12 && namedIn(text, link.title)) ||
      (host.length > 0 && fold(text).includes(host)) ||
      // The domain's name as a word: "Navan" for navan.com.
      ([...label].length >= 4 && namedIn(text, label)) ||
      // The domain's name written as words: "Reed & Mackay" for reedmackay.com. Long enough not to be a common word.
      ([...label].length >= 6 && compact.includes(label));
    if (!named) continue;
    seen.add(source.url);
    cited.push(link);
  }
  return cited;
}

/** The "Sources" block: "Title, Publisher" links. None cited, no block. */
export function sourcesBlock(links: readonly SourceLink[], language: string | null | undefined): EndBlock | null {
  if (links.length === 0) return null;
  const items = links
    .map((link) => {
      const text = link.publisher && link.publisher !== link.title ? `${link.title}, ${link.publisher}` : link.title;
      return `<li><a href="${escapeHtml(link.url)}">${escapeHtml(text)}</a></li>`;
    })
    .join("");
  return { kind: "sources", html: `<h2 id="${BLOCK_IDS.sources}">${escapeHtml(sourcesLabel(language))}</h2><ul>${items}</ul>` };
}

/* ------------------------------------------------------------------------ */
/* Recommended                                                              */
/* ------------------------------------------------------------------------ */

/** One of the website's own published articles, at its live address (lib/articles/recommended.ts). */
export type RecommendedLink = { url: string; title: string };

/** The "Recommended" block: links to the website's own related articles. None, no block. */
export function recommendedBlock(links: readonly RecommendedLink[], language: string | null | undefined): EndBlock | null {
  if (links.length === 0) return null;
  const items = links.map((link) => `<li><a href="${escapeHtml(link.url)}">${escapeHtml(link.title)}</a></li>`).join("");
  return { kind: "recommended", html: `<h2 id="${BLOCK_IDS.recommended}">${escapeHtml(recommendedLabel(language))}</h2><ul>${items}</ul>` };
}
