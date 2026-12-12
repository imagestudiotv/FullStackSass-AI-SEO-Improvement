import * as cheerio from "cheerio";

import { inScope, type SiteScope } from "@/lib/articles/link-guard";

/**
 * Finding a Free website's waiting article FASTER than the daily sitemap
 * check (Daniel, 12 Dec 2026: "without CMS connected we need to find and
 * check if they are publishing the articles ... so we can track and mark as
 * published even without CMS").
 *
 * Plenty of small sites have no sitemap, or one that a plugin refreshes once
 * a day; the article is on the blog long before. So the extra run
 * (checkSite with `discover: true`, lib/indexing/live-check.ts) also looks
 * where a new post shows first:
 *   - the site's RSS / Atom feed (announced on the home page with
 *     <link rel="alternate">, else /feed, /rss.xml, /feed.xml, /atom.xml);
 *   - its blog index (the home page link that reads "Blog", "News",
 *     "Articoli", "Știri"..., else /blog);
 *   - the home page's own newest links.
 * Every address found is still only a CANDIDATE: the page itself confirms it
 * (confirmLive / confirmAny), by its title, its section headings or - for a
 * title edited by hand - a fingerprint of the article's opening paragraphs.
 *
 * This file is the pure part (parsing and matching, no requests), so it is
 * tested with fixture HTML and XML. The requests and their limits are in
 * live-check.ts.
 */

/* ------------------------------------------------------------------------ */
/* Text                                                                     */
/* ------------------------------------------------------------------------ */

/** Lower case, accents dropped, anything but letters and digits a single space. */
export function normText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&[a-z]+;|&#\d+;/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The text fingerprint: word shingles of the article's opening paragraphs.
 *
 * A customer who copies an article by hand often changes its title (and so
 * its address), sometimes its headings too - but rarely rewrites the
 * introduction. FINGERPRINT.shingle consecutive words at a time, from the
 * first FINGERPRINT.paragraphs paragraphs (at most FINGERPRINT.words words).
 * A page is the article when at least FINGERPRINT.minShared of these
 * sequences are on it, and at least FINGERPRINT.minShare of them: a shared
 * stock sentence or two proves nothing.
 */
export const FINGERPRINT = { paragraphs: 5, words: 400, shingle: 5, minShared: 8, minShare: 0.35, pageWords: 12_000 };

const isHtml = (text: string) => /<[a-z][\s\S]*>/i.test(text);

/** The first paragraphs of some HTML, as plain text. */
export function openingText(html: string, paragraphs = FINGERPRINT.paragraphs): string {
  const $ = cheerio.load(`<div>${html}</div>`);
  return $("p")
    .toArray()
    .map((el) => $(el).text().replace(/\s+/g, " ").trim())
    .filter((text) => text.split(" ").length >= 4)
    .slice(0, paragraphs)
    .join(" ");
}

function shingles(words: string[], size = FINGERPRINT.shingle): string[] {
  const out = new Set<string>();
  for (let i = 0; i + size <= words.length; i++) out.add(words.slice(i, i + size).join(" "));
  return [...out];
}

/** The article's fingerprint, from its body HTML (or plain text). Empty when it is too short to prove anything. */
export function fingerprint(textOrHtml: string | null | undefined): string[] {
  if (!textOrHtml) return [];
  const text = isHtml(textOrHtml) ? openingText(textOrHtml) : textOrHtml;
  const words = normText(text).split(" ").filter(Boolean).slice(0, FINGERPRINT.words);
  const all = shingles(words);
  return all.length >= FINGERPRINT.minShared ? all : [];
}

/** All of a page's paragraph text, for fingerprint matching (capped). */
export function pageText(html: string): string {
  const $ = cheerio.load(html);
  const text = $("p")
    .toArray()
    .map((el) => $(el).text().replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
  return text.split(" ").slice(0, FINGERPRINT.pageWords).join(" ");
}

/** Does this page text carry the article's opening paragraphs (enough of its shingles)? */
export function fingerprintMatches(print: readonly string[] | undefined, text: string | null | undefined): boolean {
  if (!print || print.length < FINGERPRINT.minShared || !text) return false;
  const page = new Set(shingles(normText(text).split(" ").filter(Boolean)));
  const shared = print.filter((shingle) => page.has(shingle)).length;
  return shared >= FINGERPRINT.minShared && shared / print.length >= FINGERPRINT.minShare;
}

/* ------------------------------------------------------------------------ */
/* Feeds                                                                    */
/* ------------------------------------------------------------------------ */

/** Where a site's feed usually is when the home page does not say. */
export const FEED_PATHS = ["/feed", "/rss.xml", "/feed.xml", "/atom.xml"];

const absolute = (href: string | undefined | null, base: string): string | null => {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed || /^(mailto|tel|javascript|data):/i.test(trimmed) || trimmed.startsWith("#")) return null;
  try {
    const url = new URL(trimmed, base);
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
};

/** The feeds a page announces: <link rel="alternate" type="application/rss+xml|atom+xml">. */
export function feedLinks(html: string, baseUrl: string): string[] {
  const $ = cheerio.load(html);
  const out: string[] = [];
  $('link[rel~="alternate"]').each((_, el) => {
    const type = ($(el).attr("type") ?? "").toLowerCase();
    if (!/application\/(rss|atom)\+xml/.test(type)) return;
    // WordPress also announces a feed of every post's comments: the posts' feed first.
    const url = absolute($(el).attr("href"), baseUrl);
    if (url && !out.includes(url)) out.push(url);
  });
  return out.sort((a, b) => Number(/comments/i.test(a)) - Number(/comments/i.test(b)));
}

export type FeedItem = { url: string; title: string | null; /** Milliseconds, when the feed dates it. */ at: number | null };

/**
 * The items of an RSS 2.0, RSS 1.0 or Atom feed, in the feed's order (newest
 * first, as feeds are written). Null when the document is not a feed.
 */
export function parseFeed(xml: string, baseUrl: string): FeedItem[] | null {
  const head = xml.slice(0, 2000);
  if (!/<(rss|feed|rdf:RDF)\b/i.test(head)) return null;
  const $ = cheerio.load(xml, { xml: true });
  const text = (value: string) => value.replace(/\s+/g, " ").trim();
  const date = (value: string) => {
    const at = Date.parse(value.trim());
    return Number.isFinite(at) ? at : null;
  };
  const items: FeedItem[] = [];
  const seen = new Set<string>();
  const push = (link: string | null, title: string, at: number | null) => {
    if (!link || seen.has(link)) return;
    seen.add(link);
    items.push({ url: link, title: text(title) || null, at });
  };

  const entries = $("entry");
  if (entries.length > 0) {
    entries.each((_, el) => {
      const entry = $(el);
      const links = entry.children("link").toArray().map((link) => $(link));
      const alternate = links.find((link) => (link.attr("rel") ?? "alternate") === "alternate") ?? links[0];
      push(absolute(alternate?.attr("href"), baseUrl), entry.children("title").first().text(), date(entry.children("updated").first().text() || entry.children("published").first().text()));
    });
    return items;
  }

  $("item").each((_, el) => {
    const item = $(el);
    const guid = item.children("guid").first();
    const link = item.children("link").first().text().trim() || (guid.attr("isPermaLink") !== "false" ? guid.text().trim() : "");
    push(absolute(link, baseUrl), item.children("title").first().text(), date(item.children("pubDate").first().text() || item.children("dc\\:date").first().text()));
  });
  return items;
}

/* ------------------------------------------------------------------------ */
/* Links                                                                    */
/* ------------------------------------------------------------------------ */

/** Words a blog index is called by, in the app's languages (path segments and link text, normalised). */
const BLOG_WORDS = new Set(
  [
    "blog", "blogs", "news", "articles", "article", "posts", "magazine", "journal", "insights", "resources", "stories", "updates",
    "noticias", "articulos", "recursos", "revista",
    "actualites", "actualite", "nouvelles", "ressources",
    "articoli", "notizie", "risorse", "novita",
    "nachrichten", "artikel", "aktuelles", "neuigkeiten", "ratgeber", "magazin",
    "stiri", "articole", "noutati", "resurse",
  ],
);

const pathSegments = (url: string) => {
  try {
    return new URL(url).pathname.split("/").filter(Boolean);
  } catch {
    return [];
  }
};

const decode = (segment: string) => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
};

const isHomeUrl = (url: string) => pathSegments(url).length === 0;

/**
 * The home page's links to the site's blog index, best first: a path whose
 * last segment is a blog word ("/blog", "/en/news", "/stiri"), then a link
 * whose text is one ("Blog", "Știri"). Short paths only: an index is not
 * three levels deep.
 */
export function blogIndexLinks(html: string, baseUrl: string, scope: SiteScope): string[] {
  const $ = cheerio.load(html);
  const scored: { url: string; score: number; order: number }[] = [];
  $("a[href]").each((order, el) => {
    const url = absolute($(el).attr("href"), baseUrl);
    if (!url || !inScope(url, scope)) return;
    const segments = pathSegments(url);
    if (segments.length === 0 || segments.length > 2) return;
    const last = normText(decode(segments.at(-1)!));
    const label = normText($(el).text());
    const score = BLOG_WORDS.has(last) ? 0 : BLOG_WORDS.has(label) || label.split(" ").some((word) => word === "blog") ? 1 : -1;
    if (score < 0) return;
    const clean = url.replace(/[?#].*$/, "");
    const known = scored.find((entry) => entry.url === clean);
    if (known) known.score = Math.min(known.score, score);
    else scored.push({ url: clean, score, order });
  });
  return scored.sort((a, b) => a.score - b.score || a.order - b.order).map((entry) => entry.url);
}

/** Paths that are never a new article: contact, legal, shop, archives, accounts, feeds, files. */
const NOT_AN_ARTICLE =
  /(^|\/)(contact|contacts|contact-us|kontakt|contatti|contacto|contactez-nous|contacteaza-ne|about|about-us|uber-uns|ueber-uns|chi-siamo|sobre-nosotros|qui-sommes-nous|despre-noi|privacy|privacy-policy|politica-de-privacidad|datenschutz|impressum|terms|terms-and-conditions|legal|cookie|cookies|cookie-policy|cart|basket|checkout|my-account|account|login|log-in|signin|sign-in|register|signup|wp-admin|wp-login\.php|wp-content|wp-includes|wp-json|xmlrpc\.php|feed|rss|tag|tags|category|categories|categoria|categorie|kategorie|author|authors|autore|search|page|shop|store|product|products|faq|careers|jobs)(\/|$)/i;
const FILE = /\.(jpe?g|png|gif|webp|svg|ico|pdf|css|js|json|xml|txt|zip|mp4|mp3|webm|woff2?)$/i;

export type FoundLink = { url: string; text: string };

/**
 * A page's internal links that could be an article, in document order, each
 * once: on the website (or its www twin), not the home page, not a blog
 * index, not a contact, legal, shop, archive or account page, not a file.
 * Links inside <nav>, <header> and <footer> are menus, not new posts, and
 * are left out. Slug-like addresses (words-joined-by-hyphens) first.
 */
export function internalLinks(html: string, baseUrl: string, scope: SiteScope): FoundLink[] {
  const $ = cheerio.load(html);
  const found: (FoundLink & { order: number; sluggy: boolean })[] = [];
  const seen = new Set<string>();
  $("a[href]").each((order, el) => {
    const anchor = $(el);
    if (anchor.closest("nav, header, footer, [role=navigation]").length > 0) return;
    const url = absolute(anchor.attr("href"), baseUrl);
    if (!url || !inScope(url, scope) || isHomeUrl(url)) return;
    let path: string;
    try {
      path = new URL(url).pathname;
    } catch {
      return;
    }
    if (NOT_AN_ARTICLE.test(path) || FILE.test(path) || /\/page\/\d+/i.test(path)) return;
    const segments = pathSegments(url);
    const last = normText(decode(segments.at(-1) ?? ""));
    if (segments.length <= 2 && BLOG_WORDS.has(last)) return;
    const key = url.replace(/\/+$/, "");
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ url, text: anchor.text().replace(/\s+/g, " ").trim(), order, sluggy: /[\p{L}\p{N}]+-[\p{L}\p{N}]+-[\p{L}\p{N}]+/u.test(decode(segments.at(-1) ?? "")) });
  });
  return found.sort((a, b) => Number(b.sluggy) - Number(a.sluggy) || a.order - b.order).map(({ url, text }) => ({ url, text }));
}
