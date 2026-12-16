import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { inScope, type LinkTarget, type SiteScope } from "@/lib/articles/link-guard";
import { customerTitleSql, liveOnSiteSql, publicRevisionSql } from "@/lib/articles/review";
import { keyWords, overlap, pathWords } from "@/lib/articles/link-words";
import { cachedPages, fetchWithinScope, verifyUrls, type VerifyOptions } from "@/lib/articles/link-verify";
import { kindAnchors, kindRank, usefulPageKind, type UsefulKind } from "@/lib/articles/useful-pages";
import { extractLocs, isSitemapIndex, isUsefulPath } from "@/lib/backlinks/sitemap";
import { db } from "@/lib/db";
import { isWordPress, shopSite } from "@/lib/websites/article-locales";
import { recoverMovedArticle } from "@/lib/publishing/live-address";
import { articles, pages } from "@/lib/db/schema";

/**
 * The pages an article may link to on its own website: candidates from what
 * we already know, each VERIFIED before it can become a link.
 *
 * Candidates come from:
 *  - pages our crawl fetched successfully (2xx; a 404 page has a title too,
 *    and used to be offered as a target);
 *  - articles we published there, at the URL the CMS or plugin reported;
 *  - pages already verified for this website (the cache);
 *  - the site's own sitemap: the configured sitemapUrl, else the Sitemap:
 *    lines in robots.txt, else the usual WordPress locations. Bounded: a few
 *    files, a few child sitemaps, a few hundred entries;
 *  - the links on its home page (its navigation), as the analysis recorded
 *    them - the only list of pages a site without a sitemap has.
 *
 * The cache is filled before the first article is written: the website
 * analysis discovers and verifies the site's pages (lib/articles/
 * site-pages.ts), so a new customer's first article has them too.
 *
 * A sitemap entry is only a candidate - sitemaps go stale. The most relevant
 * candidates are then checked (link-verify.ts), and only pages that answer as
 * real pages on this site come back as targets.
 */

/** A candidate must share this many distinctive words with the article. */
const MIN_OVERLAP = 2;
/** Sitemap files fetched per discovery, robots.txt included. */
const MAX_SITEMAP_FETCHES = 8;
/** Child sitemaps followed from an index. */
const MAX_CHILD_SITEMAPS = 5;
/** Entries read from sitemaps. */
const MAX_SITEMAP_ENTRIES = 500;
const MAX_SITEMAP_BYTES = 2 * 1024 * 1024;
/** Pages verified per article. */
const MAX_VERIFY = 12;
/** Fill-in pages (useful in any article) verified per article, on top of MAX_VERIFY. Usually cached. */
const MAX_FILL_VERIFY = 6;
/** Home-page links read as candidates. */
const MAX_NAVIGATION_LINKS = 100;
/** Our own articles found again at a new address, per article written (see findVerifiedTargets). */
const MAX_RECOVERIES = 2;
/** A crawl older than this is not considered a sign the page still exists. */
const CRAWL_FRESHNESS_MS = 60 * 24 * 60 * 60 * 1000;

type Candidate = { url: string; title: string | null };

/**
 * A page's own name, without the site name most titles end with
 * ("Destination Wedding Photography | ImageStudio"). Otherwise the brand
 * name, which appears all over an article, becomes the anchor text.
 */
export function pageTitle(title: string | null): string | null {
  if (!title) return null;
  const first = title.split(/\s+[|–—·•]\s+|\s+-\s+/)[0]?.trim();
  return first || title.trim() || null;
}

/** Sitemap files to try, most authoritative first. */
async function sitemapSources(scope: SiteScope, configured: string | null, options: VerifyOptions): Promise<string[]> {
  if (configured && inScope(configured, scope)) return [configured];

  const fromRobots: string[] = [];
  if (options.stopAt !== undefined && Date.now() >= options.stopAt) return [];
  const robots = await fetchWithinScope(
    `${scope.origin}/robots.txt`,
    scope,
    { maxBytes: 64 * 1024, readBody: () => true },
    options,
  );
  if (robots.ok && robots.body) {
    for (const match of robots.body.matchAll(/^\s*sitemap:\s*(\S+)/gim)) {
      if (inScope(match[1], scope)) fromRobots.push(match[1]);
    }
  }
  const common = ["/wp-sitemap.xml", "/sitemap_index.xml", "/sitemap.xml"].map((path) => `${scope.origin}${path}`);
  return [...new Set([...fromRobots.slice(0, 3), ...common])];
}

/** Child sitemaps worth reading: pages and posts before tags, authors and archives. */
function childOrder(loc: string): number {
  if (/(tag|categor|author|user|taxonom|archive|attachment|product_cat)/i.test(loc)) return 3;
  if (/page/i.test(loc)) return 0;
  if (/post/i.test(loc)) return 1;
  return 2;
}

/**
 * The same for a site that may be a shop: its product categories right after
 * its pages, then products. Otherwise the first few hundred posts and
 * products fill the list, and the categories are never in it.
 */
function shopChildOrder(wordpress: boolean): (loc: string) => number {
  return (loc) => {
    if (/product_cat|product-?categor|collection/i.test(loc) || (!wordpress && /categor/i.test(loc))) return 0.5;
    const order = childOrder(loc);
    return order === 2 && /product/i.test(loc) ? 0.75 : order;
  };
}

/**
 * Page URLs listed in the site's sitemap, bounded. `shop`: an online shop's
 * categories are pages too, and are read before its posts (used with the
 * safer article writer, lib/articles/article-guard.ts).
 */
export async function sitemapCandidates(
  scope: SiteScope,
  configured: string | null,
  options: VerifyOptions & { shop?: boolean } = {},
): Promise<string[]> {
  let fetches = 0;
  const read = async (url: string): Promise<string | null> => {
    if (fetches >= MAX_SITEMAP_FETCHES || !inScope(url, scope)) return null;
    if (options.stopAt !== undefined && Date.now() >= options.stopAt) return null;
    fetches += 1;
    const result = await fetchWithinScope(url, scope, { maxBytes: MAX_SITEMAP_BYTES, readBody: () => true }, options);
    if (!result.ok || !result.body || !/<(urlset|sitemapindex)\b/i.test(result.body)) return null;
    return result.body;
  };

  for (const source of await sitemapSources(scope, configured, options)) {
    const xml = await read(source);
    if (!xml) continue;

    let entries = extractLocs(xml).map((entry) => entry.loc);
    let files: string[] = [source];
    if (isSitemapIndex(xml)) {
      const order = options.shop ? shopChildOrder(isWordPress([source, ...entries])) : childOrder;
      files = [source, ...entries];
      const children = [...entries].sort((a, b) => order(a) - order(b)).slice(0, MAX_CHILD_SITEMAPS);
      entries = [];
      for (const child of children) {
        const childXml = await read(child);
        if (childXml && !isSitemapIndex(childXml)) entries.push(...extractLocs(childXml).map((entry) => entry.loc));
        if (entries.length >= MAX_SITEMAP_ENTRIES) break;
      }
    }

    const productCategories = options.shop === true && shopSite(entries, files).plainCategories;
    const urls = entries.filter((url) => {
      if (!inScope(url, scope)) return false;
      try {
        return isUsefulPath(new URL(url).pathname, { productCategories });
      } catch {
        return false;
      }
    });
    return [...new Set(urls)].slice(0, MAX_SITEMAP_ENTRIES);
  }
  return [];
}

/**
 * The links on the website's home page, as the analysis recorded them
 * (analyze-website.ts record-page: pages.internal_links): its navigation,
 * which on a site without a sitemap is the only list of its pages.
 * Candidates only, like sitemap entries.
 */
export function navigationCandidates(
  rows: { url: string; internalLinks: unknown }[],
  scope: SiteScope,
): string[] {
  const depth = (url: string) => {
    try {
      return new URL(url).pathname.replace(/\/+$/, "").length;
    } catch {
      return Number.MAX_SAFE_INTEGER;
    }
  };
  const home = rows.filter((row) => inScope(row.url, scope)).sort((a, b) => depth(a.url) - depth(b.url))[0];
  if (!home || !Array.isArray(home.internalLinks)) return [];
  const urls: string[] = [];
  for (const link of home.internalLinks.slice(0, MAX_NAVIGATION_LINKS)) {
    if (typeof link !== "string") continue;
    try {
      const url = new URL(link, home.url);
      url.hash = "";
      url.search = "";
      if (inScope(url, scope) && isUsefulPath(url.pathname)) urls.push(url.toString());
    } catch {
      // Not an address.
    }
  }
  return [...new Set(urls)];
}

export type InventoryInput = {
  websiteId: string;
  scope: SiteScope;
  sitemapUrl: string | null;
  /** What the article is about: its title and target keyword. */
  subject: string;
  /** Never offered: the article itself. */
  excludeUrls?: string[];
  /** How many targets are wanted (the website's internalLinkTarget). */
  limit: number;
  /** An online shop's categories count as pages (sitemapCandidates). */
  shop?: boolean;
};

/**
 * Verified pages this article may link to, most relevant first.
 *
 * First the pages that share MIN_OVERLAP distinctive words with the article.
 * When those are fewer than `limit`, the website's pages useful to a reader
 * of any article follow (lib/articles/useful-pages.ts: product, service,
 * pricing, demo, example or report, case study or showcase, contact - never
 * privacy, terms, cookie, login, sign-up, cart or "apply" pages), each with
 * the words that may carry a link to it. Empty only when the site has none
 * of either that verifiably exists.
 */
export async function findVerifiedTargets(input: InventoryInput, options: VerifyOptions = {}): Promise<LinkTarget[]> {
  if (input.limit <= 0) return [];
  const { websiteId, scope } = input;
  const now = (options.now ?? (() => new Date()))();

  const crawled = await db
    .select({ url: pages.url, title: pages.title, statusCode: pages.statusCode, crawledAt: pages.crawledAt, internalLinks: pages.internalLinks })
    .from(pages)
    .where(eq(pages.websiteId, websiteId));
  const published = await db
    .select({ id: articles.id, url: articles.publishedUrl, title: customerTitleSql })
    .from(articles)
    // Not translations (lib/articles/translations.ts): an article links pages in its own language.
    .where(and(eq(articles.websiteId, websiteId), liveOnSiteSql, isNotNull(articles.publishedUrl), isNull(articles.translationOf), sql`${publicRevisionSql}`));
  const verified = await cachedPages(websiteId, now);

  const candidates: Candidate[] = [
    ...verified.filter((v) => v.isHtml).map((v) => ({ url: v.finalUrl ?? v.url, title: v.title })),
    ...crawled
      .filter(
        (row) =>
          row.statusCode !== null &&
          row.statusCode >= 200 &&
          row.statusCode < 300 &&
          (!row.crawledAt || now.getTime() - row.crawledAt.getTime() < CRAWL_FRESHNESS_MS),
      )
      .map((row) => ({ url: row.url, title: row.title })),
    ...published.map((row) => ({ url: row.url as string, title: row.title })),
  ];

  const subjectWords = keyWords(input.subject);
  const excluded = new Set(input.excludeUrls ?? []);
  const scoreOf = (candidate: Candidate) =>
    overlap(subjectWords, new Set([...keyWords(candidate.title ?? ""), ...keyWords(pathWords(candidate.url))]));

  let productCategories = false;
  const usable = (url: string) => {
    if (!inScope(url, scope) || excluded.has(url)) return false;
    try {
      return isUsefulPath(new URL(url).pathname, { productCategories });
    } catch {
      return false;
    }
  };
  const ranked = new Map<string, { candidate: Candidate; score: number }>();
  const consider = (candidate: Candidate) => {
    if (!usable(candidate.url)) return;
    const score = scoreOf(candidate);
    if (score < MIN_OVERLAP) return;
    const existing = ranked.get(candidate.url);
    if (!existing || score > existing.score) ranked.set(candidate.url, { candidate, score });
  };
  candidates.forEach(consider);

  /*
    The pages useful in any article, for the slots relevance leaves empty.
    The first title known for a page is kept (the cache's, then the crawl's).
  */
  const useful = new Map<string, { candidate: Candidate; kind: UsefulKind }>();
  const considerUseful = (candidate: Candidate) => {
    if (!usable(candidate.url) || ranked.has(candidate.url)) return;
    const kind = usefulPageKind(candidate.url, candidate.title);
    if (!kind) return;
    const existing = useful.get(candidate.url);
    if (!existing || (!existing.candidate.title && candidate.title)) useful.set(candidate.url, { candidate, kind });
  };

  // The sitemap and the home page's navigation only when what we already know is not enough.
  if (ranked.size < input.limit) {
    const listed = [
      ...(await sitemapCandidates(scope, input.sitemapUrl, { ...options, shop: input.shop })),
      ...navigationCandidates(crawled, scope),
    ].map((url) => ({ url, title: null }));
    if (input.shop) productCategories = shopSite(listed.map((entry) => entry.url)).plainCategories;
    listed.forEach(consider);
    listed.forEach(considerUseful);
  }
  candidates.forEach(considerUseful);

  const shortlist = [...ranked.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.min(MAX_VERIFY, Math.max(input.limit * 3, input.limit)));
  const fillList =
    // Checked only when the relevant ones may not be enough once verified.
    shortlist.length < input.limit * 2
      ? [...useful.values()]
          .filter((entry) => !ranked.has(entry.candidate.url))
          .sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.candidate.url.length - b.candidate.url.length)
          .slice(0, MAX_FILL_VERIFY)
      : [];
  if (shortlist.length === 0 && fillList.length === 0) return [];

  const verdicts = await verifyUrls(
    websiteId,
    [...shortlist, ...fillList].map((entry) => entry.candidate.url),
    scope,
    options,
  );

  /*
    One of our own articles whose recorded address the site says is gone was
    usually given another address on the site (live test of 2026-11-29): found
    again by its WordPress post id, recorded, and linked there
    (lib/publishing/live-address.ts). A few per article, at most.
  */
  const ours = new Map(published.map((row) => [row.url as string, row.id]));
  let recoveries = 0;
  const targets = new Map<string, LinkTarget>();
  for (const { candidate } of shortlist) {
    const verdict = verdicts.get(candidate.url);
    const articleId = ours.get(candidate.url);
    if (verdict?.status === "missing" && articleId && recoveries < MAX_RECOVERIES) {
      recoveries += 1;
      const moved = await recoverMovedArticle({ id: articleId, websiteId }, candidate.url, scope, options).catch(() => null);
      if (moved && !excluded.has(moved) && !targets.has(moved)) {
        const title = pageTitle(candidate.title) ?? pathWords(moved);
        const score = overlap(subjectWords, new Set([...keyWords(title), ...keyWords(pathWords(moved))]));
        if (score >= MIN_OVERLAP) targets.set(moved, { url: moved, title, score });
      }
      continue;
    }
    if (!verdict || verdict.status !== "ok" || !verdict.isHtml) continue;
    const url = verdict.finalUrl ?? candidate.url;
    if (excluded.has(url) || targets.has(url)) continue;
    const title = pageTitle(verdict.title ?? candidate.title) ?? pathWords(url);
    // Scored again on what the page actually says it is.
    const score = overlap(subjectWords, new Set([...keyWords(title), ...keyWords(pathWords(url))]));
    if (score >= MIN_OVERLAP) targets.set(url, { url, title, score });
  }
  const relevant = [...targets.values()].sort((a, b) => b.score - a.score);
  if (relevant.length >= input.limit) return relevant;

  // Judged again on where the page landed and what it calls itself.
  const fill: LinkTarget[] = [];
  for (const { candidate } of fillList) {
    const verdict = verdicts.get(candidate.url);
    if (!verdict || verdict.status !== "ok" || !verdict.isHtml) continue;
    const url = verdict.finalUrl ?? candidate.url;
    if (!usable(url) || targets.has(url) || fill.some((target) => target.url === url)) continue;
    const kind = usefulPageKind(url, verdict.title ?? candidate.title);
    if (!kind) continue;
    fill.push({ url, title: pageTitle(verdict.title ?? candidate.title) ?? pathWords(url), score: 0, anchors: kindAnchors(kind) });
  }
  return [...relevant, ...fill];
}
