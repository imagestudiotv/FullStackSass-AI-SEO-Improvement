import * as cheerio from "cheerio";
import type { Element } from "domhandler";

import { isTldrHeading, NON_SECTION_IDS } from "@/lib/articles/article-blocks";
import { headingId } from "@/lib/articles/link-guard";
import { repGetAppLink } from "@/lib/articles/link-rel";
import { sanitizeHtml } from "@/lib/articles/sanitize";

/**
 * The table of contents, built from the article's real headings.
 *
 * It used to be requested from the writer ("open with a short contents list
 * linking to the main headings"), which produced lists linking to ids that
 * did not exist, duplicated ids, and entries for sections the article never
 * had. Now the writer is not asked for one; this builds it:
 *
 *  - every H2 gets a unique, safe id (an id it already had is kept when it
 *    is valid and not already taken);
 *  - any contents list already in the article - a list made only of
 *    "#section" links - is removed, with its label, so the result never
 *    holds two;
 *  - when the website has "Table of contents" on and the article has at
 *    least MIN_SECTIONS main headings, a list of links to them goes in
 *    before the first one (after the introduction and its TL;DR).
 *
 * The TL;DR and the blocks added at the end (Sources, Recommended, the
 * contact card; lib/articles/article-blocks.ts) are not sections: they are
 * never listed, and the list goes after the TL;DR (Daniel's benchmark
 * article, 2026-11-30: intro, TL;DR, then the contents).
 *
 * Deterministic and idempotent: running it again changes nothing.
 */

const MIN_SECTIONS = 2;
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,80}$/;

/** The contents label, in the article's language. English when unknown. */
const LABELS: Record<string, string> = {
  en: "Contents",
  es: "Contenido",
  fr: "Sommaire",
  it: "Indice",
  de: "Inhalt",
  pt: "Índice",
  nl: "Inhoud",
  ro: "Cuprins",
};
const ALL_LABELS = new Set(Object.values(LABELS).map((label) => label.toLowerCase()));

export function contentsLabel(language: string | null | undefined): string {
  const code = (language ?? "").trim().toLowerCase();
  const byName: Record<string, string> = {
    english: "en",
    spanish: "es",
    french: "fr",
    italian: "it",
    german: "de",
    portuguese: "pt",
    dutch: "nl",
    romanian: "ro",
  };
  const key = byName[code] ?? code.slice(0, 2);
  return LABELS[key] ?? LABELS.en;
}

type Api = cheerio.CheerioAPI;

/** Unique, safe ids on every heading; duplicates and unsafe ids replaced. */
function assignHeadingIds($: Api): Element[] {
  const taken = new Set<string>();
  const headings = $("h2, h3, h4, h5, h6").toArray();
  for (const heading of headings) {
    const current = $(heading).attr("id");
    if (current && SAFE_ID.test(current) && !taken.has(current)) {
      taken.add(current);
      continue;
    }
    const base = headingId($(heading).text());
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    $(heading).attr("id", id);
  }
  return headings.filter(
    (heading) => heading.name === "h2" && !NON_SECTION_IDS.has($(heading).attr("id") ?? "") && !isTldrHeading($(heading).text()),
  );
}

/** A list whose every item is one "#section" link: a contents list. */
function isContentsList($: Api, list: Element): boolean {
  const items = $(list).children("li").toArray();
  if (items.length === 0) return false;
  return items.every((item) => {
    const links = $(item).find("a");
    return links.length === 1 && ($(links[0]).attr("href") ?? "").startsWith("#") && $(item).text().trim() === $(links[0]).text().trim();
  });
}

function removeContentsLists($: Api) {
  for (const list of $("ul, ol").toArray()) {
    if (!isContentsList($, list)) continue;
    const label = $(list).prev();
    if (label.is("p") && ALL_LABELS.has(label.text().trim().toLowerCase())) label.remove();
    $(list).remove();
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function applyTableOfContents(
  html: string,
  options: {
    enabled: boolean;
    language?: string | null;
    /** The website's own hosts, so its links stay followed (see sanitize.ts). */
    siteHosts?: ReadonlySet<string>;
  },
): string {
  const $ = cheerio.load(html, null, false);
  removeContentsLists($);
  const sections = assignHeadingIds($);

  if (options.enabled && sections.length >= MIN_SECTIONS) {
    const items = sections
      .map((heading) => {
        const text = $(heading).text().replace(/\s+/g, " ").trim();
        return `<li><a href="#${$(heading).attr("id")}">${escapeHtml(text)}</a></li>`;
      })
      .join("");
    $(sections[0]).before(`<p><strong>${escapeHtml(contentsLabel(options.language))}</strong></p><ul>${items}</ul>`);
  }
  return sanitizeHtml($.html(), { siteHosts: options.siteHosts });
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();
const idsIn = ($: Api) => $("[id]").toArray().map((el) => $(el).attr("id") as string);

/**
 * Section links that became a full address of RepGet's app ("https://<app>/
 * admin/network/<id>#prices": link-rel.ts says how) written as "#prices"
 * again; a link to the app with no section loses its link and keeps its
 * words. Returns the links it rewrote.
 */
function appLinksToSections($: Api): Set<Element> {
  const rewritten = new Set<Element>();
  for (const link of $("a[href]").toArray()) {
    const app = repGetAppLink($(link).attr("href"));
    if (!app) continue;
    if (!app.fragment) {
      $(link).replaceWith($(link).contents());
      continue;
    }
    // No longer a link to another site: not in a new tab, not nofollow.
    $(link).attr("href", `#${app.fragment}`).removeAttr("target").removeAttr("rel");
    rewritten.add(link);
  }
  return rewritten;
}

/**
 * Re-points each "#section" link whose target is gone at the heading with
 * the same text (or whose text gives that id). Returns the links no heading
 * fits. Every heading must have its id (assignHeadingIds).
 */
function repointSectionLinks($: Api): Element[] {
  const ids = new Set(idsIn($));
  const headings = $("h2, h3, h4, h5, h6").toArray();
  const dead: Element[] = [];
  for (const link of $('a[href^="#"]').toArray()) {
    const target = ($(link).attr("href") ?? "").slice(1);
    if (!target || ids.has(target)) continue;
    const text = normalize($(link).text());
    const match = headings.find((heading) => normalize($(heading).text()) === text || headingId($(heading).text()) === target);
    if (match) $(link).attr("href", `#${$(match).attr("id")}`);
    else dead.push(link);
  }
  return dead;
}

/**
 * Makes every "#section" link point at a heading that exists, for content
 * that has been edited or pasted since it was written: unique ids on every
 * heading, and a section link whose target is gone re-pointed at the
 * heading with the same text. A section link that became an address of
 * RepGet's app is one again, or plain words when no heading fits. Changes
 * nothing else, and nothing at all when everything already resolves.
 */
export function repairSectionLinks(html: string, siteHosts?: ReadonlySet<string>): string {
  const $ = cheerio.load(html, null, false);
  const before = $.html();
  const rewritten = appLinksToSections($);
  assignHeadingIds($);
  for (const link of repointSectionLinks($)) if (rewritten.has(link)) $(link).replaceWith($(link).contents());
  const after = $.html();
  return after === before ? html : sanitizeHtml(after, { siteHosts });
}

/**
 * The same for an article being SAVED (the admin's and the customer's
 * editor), so what is stored and checked is already right. For a customer's
 * article only, never RepGet's own blog. Call it on the editor's HTML BEFORE
 * sanitizeHtml: the sanitiser only knows the ids as written, this also finds
 * a heading by its text.
 *
 * Besides repairSectionLinks' work, a contents entry whose section was
 * deleted goes with it. Every other link is left as written, a customer's
 * own address with the same path or "#name" included, and an article with
 * nothing to repair comes back byte for byte.
 */
export function fixSectionLinks(html: string): string {
  if (!/href/i.test(html)) return html;
  const $ = cheerio.load(html, null, false);
  const appLinks = $("a[href]").toArray().some((link) => repGetAppLink($(link).attr("href")) !== null);
  const ids = idsIn($);
  const unclear = $('a[href^="#"]')
    .toArray()
    .map((link) => ($(link).attr("href") ?? "").slice(1))
    .some((target) => target !== "" && (!ids.includes(target) || ids.indexOf(target) !== ids.lastIndexOf(target)));
  if (!appLinks && !unclear) return html;

  const rewritten = appLinksToSections($);
  assignHeadingIds($);
  // Read before anything is taken out: a list stops looking like one once an entry is plain text.
  const contents = $("ul, ol").toArray().filter((list) => isContentsList($, list));
  for (const link of repointSectionLinks($)) {
    const entry = $(link).closest("li");
    if (entry.length && contents.some((list) => list === entry.parent()[0])) entry.remove();
    else if (rewritten.has(link)) $(link).replaceWith($(link).contents());
  }
  for (const list of contents) {
    if ($(list).children("li").length > 0) continue;
    const label = $(list).prev();
    if (label.is("p") && ALL_LABELS.has(label.text().trim().toLowerCase())) label.remove();
    $(list).remove();
  }
  return $.html();
}
