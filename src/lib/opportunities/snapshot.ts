import "server-only";

import { and, desc, eq, ne, sql } from "drizzle-orm";

import { crawlSite, type CrawlResult } from "@/lib/audit/crawler";
import { db } from "@/lib/db";
import { articles, audits, crawls, issues, pages, sitePosts, websites } from "@/lib/db/schema";
import { safeFetch } from "@/lib/net/safe-fetch";
import { FREE_PLAN } from "@/lib/plans/free-plan";
import { runPageSpeed, type PageSpeedMetrics, type PageSpeedResult } from "@/lib/site-intel/pagespeed";
import { CRAWLER_USER_AGENT } from "@/lib/websites/crawl";

import { loadDeep } from "./deep/load";
import { BLOG_LIKE, homepageLacksQuestions, isBrokenStatus, MIN_PAGES_TO_JUDGE, type Coverage, type SiteSnapshot } from "./detect/rules";

/**
 * Everything the rules look at for one website, read in one go: the website's
 * profile, the pages of its last finished Website Health check (a website
 * without one: up to 10 pages read here, kept in memory only), its WordPress
 * posts, a fresh fetch of its homepage (the raw HTML: forms, widgets,
 * scripts), its sitemap and - when the key is set - PageSpeed on a phone. A part that
 * cannot be read is left empty; the rules that need it stay quiet.
 */

export type LoadedSite = {
  website: typeof websites.$inferSelect;
  snapshot: SiteSnapshot;
  /** Titles of articles RepGet wrote for this website, for the blog preview. */
  articleTitles: string[];
  /** What became of the speed test, for the scan's record: without it a failed test looks like a fast website. */
  speedNote: string;
};

/** "speed 3.2 s" | "speed test failed: PageSpeed 429" | "speed not tested: no key" */
export function speedNoteOf(result: PageSpeedResult | null): string {
  if (!result) return "speed not tested";
  if (result.status === "unavailable") return "speed not tested: no key";
  if (result.status === "failed") return `speed test failed: ${result.error.replace(/key=[^&\s]+/gi, "key=***").slice(0, 80)}`;
  const seconds = result.metrics.lcpMs === null ? "no main content measured" : `${(result.metrics.lcpMs / 1000).toFixed(1)} s`;
  return `speed ${seconds}${result.cached ? ` (measured ${result.fetchedAt.slice(0, 10)})` : ""}`;
}

function strings(value: unknown, max = 20): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item : item && typeof item === "object" && typeof (item as { name?: unknown }).name === "string" ? (item as { name: string }).name : null))
    .filter((item): item is string => Boolean(item && item.trim()))
    .slice(0, max);
}

async function fetchText(url: string, maxBytes: number): Promise<string | null> {
  try {
    const response = await safeFetch(url, {
      headers: { "user-agent": CRAWLER_USER_AGENT, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
      timeoutMs: 20_000,
      maxBytes,
      overflow: "truncate",
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

/** <url><loc>..</loc><lastmod>..</lastmod></url> entries, or a sitemap index's children. */
export function parseSitemap(xml: string): { urls: { url: string; lastmod: Date | null }[]; children: string[] } {
  const urls: { url: string; lastmod: Date | null }[] = [];
  const children: string[] = [];
  for (const block of xml.matchAll(/<(url|sitemap)>([\s\S]*?)<\/\1>/gi)) {
    const loc = /<loc>\s*([^<\s]+)\s*<\/loc>/i.exec(block[2])?.[1]?.replace(/&amp;/g, "&");
    if (!loc) continue;
    const lastmodRaw = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i.exec(block[2])?.[1];
    const lastmod = lastmodRaw && !Number.isNaN(Date.parse(lastmodRaw)) ? new Date(lastmodRaw) : null;
    if (block[1].toLowerCase() === "sitemap") children.push(loc);
    else urls.push({ url: loc, lastmod });
  }
  return { urls, children };
}

export type SitemapRead = {
  /** The blog part, with dates. */
  blog: { url: string; lastmod: Date | null }[];
  /** Every other address. */
  pages: string[];
  /** Every part that can hold a page was read to its end. */
  complete: boolean;
};

/** A sitemap index's page parts read, at most. */
const MAX_PAGE_SITEMAPS = 4;
const BLOG_SITEMAP = /post|blog|news|article/i;
/** Parts that never list a page of the business: authors, tags, pictures, videos. */
const SKIP_SITEMAP = /author|tag|image|video|users/i;

/** Read to its closing tag, not cut off at the size limit. */
const whole = (xml: string) => /<\/(urlset|sitemapindex)>\s*$/i.test(xml.slice(-200));

export async function readSitemap(website: { url: string; sitemapUrl: string | null }, read: (url: string) => Promise<string | null> = (url) => fetchText(url, 3_000_000)): Promise<SitemapRead> {
  const nothing: SitemapRead = { blog: [], pages: [], complete: false };
  let root: string;
  try {
    root = website.sitemapUrl || new URL("/sitemap.xml", website.url).toString();
  } catch {
    return nothing;
  }
  const xml = await read(root);
  if (!xml) return nothing;
  const top = parseSitemap(xml);
  const blog = top.urls.filter((entry) => BLOG_LIKE.test(entry.url));
  const pageUrls = top.urls.filter((entry) => !BLOG_LIKE.test(entry.url)).map((entry) => entry.url);
  // A sitemap index: its post / blog / news children (WordPress, Yoast, Rank Math name them so; all their entries are posts)...
  const blogChildren = top.children.filter((loc) => BLOG_SITEMAP.test(sitemapName(loc))).slice(0, 2);
  // ... and the ones that list pages, "page" first.
  const rest = top.children.filter((loc) => !BLOG_SITEMAP.test(sitemapName(loc)) && !SKIP_SITEMAP.test(sitemapName(loc)));
  const pageChildren = rest.sort((a, b) => Number(/page/i.test(sitemapName(b))) - Number(/page/i.test(sitemapName(a)))).slice(0, MAX_PAGE_SITEMAPS);
  const [blogXml, pagesXml] = await Promise.all([Promise.all(blogChildren.map(read)), Promise.all(pageChildren.map(read))]);
  for (const child of blogXml) if (child) blog.push(...parseSitemap(child).urls);
  for (const child of pagesXml) if (child) pageUrls.push(...parseSitemap(child).urls.map((entry) => entry.url).filter((url) => !BLOG_LIKE.test(url)));
  return {
    blog: blog.slice(0, 2000),
    pages: pageUrls.slice(0, 5000),
    complete:
      whole(xml) &&
      rest.length === pageChildren.length &&
      pageUrls.length > 0 &&
      pageUrls.length <= 5000 &&
      pagesXml.every((child) => child !== null && whole(child) && parseSitemap(child).children.length === 0),
  };
}

function sitemapName(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

/** Pages read for a website without a finished Website Health check: as many as Free's own check. */
export const OWN_READ_PAGES = FREE_PLAN.auditPages;
/** The whole read's time limit: a website slower than this is not judged on its pages. */
export const OWN_READ_MS = 90_000;

/**
 * Up to OWN_READ_PAGES pages of the website, in memory: no crawl, page or
 * audit row, no notice, no credits, and Free's monthly check stays unused.
 * Null when it could not be read in time.
 */
export async function readOwnPages(url: string, options: { crawl?: typeof crawlSite; limitMs?: number } = {}): Promise<CrawlResult | null> {
  const limit = options.limitMs ?? OWN_READ_MS;
  const stopAt = Date.now() + limit;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (options.crawl ?? crawlSite)(url, OWN_READ_PAGES, async () => {
        // Ends the crawl itself too, not only the wait for it.
        if (Date.now() > stopAt) throw new Error("Out of time");
      }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), limit);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A failed page that answered with "gone" or a server error (lib/websites/crawl.ts's words, kept by the check as "unreachable_page"). */
const BROKEN_REASON = /\breturned (404|410|50[0-2]|50[4-9])\b/;
/** Failed pages asked for again, at most. */
const MAX_BROKEN = 5;

/**
 * The broken ones among pages that failed, each asked for once more now: a
 * page repaired since the check, or down for a moment, is not shown to the
 * owner as broken. The check keeps failed pages as issues, not as pages.
 */
export async function stillBroken(failed: string[]): Promise<{ url: string; statusCode: number }[]> {
  const asked = await Promise.all(
    [...new Set(failed)].slice(0, MAX_BROKEN).map(async (url) => {
      try {
        const response = await safeFetch(url, { headers: { "user-agent": CRAWLER_USER_AGENT, accept: "text/html,*/*;q=0.8" }, timeoutMs: 15_000, maxBytes: 100_000, overflow: "truncate" });
        return { url, statusCode: response.status };
      } catch {
        return null;
      }
    }),
  );
  return asked.filter((page): page is { url: string; statusCode: number } => page !== null && isBrokenStatus(page.statusCode));
}

/** The pages the last Website Health check could not open because they are gone. */
async function brokenInLastCheck(websiteId: string): Promise<string[]> {
  const [audit] = await db.select({ id: audits.id }).from(audits).where(eq(audits.websiteId, websiteId)).orderBy(desc(audits.createdAt)).limit(1);
  if (!audit) return [];
  const rows = await db
    .select({ url: issues.url, detail: issues.detail })
    .from(issues)
    .where(and(eq(issues.auditId, audit.id), eq(issues.type, "unreachable_page")))
    .limit(50);
  return rows.filter((row) => BROKEN_REASON.test(row.detail ?? "")).map((row) => row.url).filter((url): url is string => Boolean(url));
}

/** What is known of the website's pages: the check's (or our own read's), and the sitemap's. */
export function coverageOf(input: {
  stored: { pagesFound: number; pagesCrawled: number; rows: number } | null;
  own: CrawlResult | null;
  sitemap: SitemapRead;
}): Coverage {
  const { stored, own, sitemap } = input;
  const read = stored ? stored.rows : (own?.pages.length ?? 0);
  const crawledAll = stored
    ? // Nothing found beyond what was read; or out of links before any plan's
      // page limit, give or take an address that only led to another one.
      stored.pagesCrawled >= stored.pagesFound || (stored.pagesCrawled < FREE_PLAN.auditPages && stored.pagesFound - stored.pagesCrawled <= 2)
    : own !== null && own.failures.every((failure) => BROKEN_REASON.test(failure.reason)) && (own.pages.length < OWN_READ_PAGES || own.discovered <= own.pages.length);
  const sitemapWhole = sitemap.complete && sitemap.pages.length >= MIN_PAGES_TO_JUDGE;
  return {
    read,
    complete: (read > 0 && crawledAll) || sitemapWhole,
    knownUrls: [...new Set([...sitemap.pages, ...(own?.pages ?? []).flatMap((page) => page.internalUrls)])],
  };
}

/**
 * `deep`: the kinds that need the main pages read: the deeper checks, and
 * "no_faq", which says something about the whole website. None (the default)
 * reads no more pages than before they existed.
 */
export async function loadSite(websiteId: string, options: { pageSpeed?: boolean; now?: Date; deep?: ReadonlySet<string> } = {}): Promise<LoadedSite | null> {
  const now = options.now ?? new Date();
  const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
  if (!website) return null;
  const [[crawl], pageRows, postRows, articleRows] = await Promise.all([
    // The last FINISHED check: a newer one still running, or failed, says nothing.
    db
      .select({ pagesFound: crawls.pagesFound, pagesCrawled: crawls.pagesCrawled })
      .from(crawls)
      .where(and(eq(crawls.websiteId, websiteId), eq(crawls.status, "completed")))
      .orderBy(sql`${crawls.finishedAt} desc nulls last`)
      .limit(1),
    db.select({ url: pages.url, title: pages.title, h1: pages.h1, statusCode: pages.statusCode }).from(pages).where(eq(pages.websiteId, websiteId)).limit(400),
    db.select({ url: sitePosts.url, publishedAt: sitePosts.publishedAt }).from(sitePosts).where(eq(sitePosts.websiteId, websiteId)).orderBy(desc(sitePosts.publishedAt)).limit(500),
    db
      .select({ title: articles.title })
      .from(articles)
      .where(and(eq(articles.websiteId, websiteId), ne(articles.status, "failed")))
      .orderBy(desc(articles.createdAt))
      .limit(3),
  ]);

  const homepageUrl = website.url;
  // A check whose pages are gone is no check.
  const stored = crawl && pageRows.length > 0 ? { ...crawl, rows: pageRows.length } : null;
  const [homepageHtml, sitemap, own, speed] = await Promise.all([
    fetchText(homepageUrl, 2_500_000),
    readSitemap(website),
    stored ? Promise.resolve(null) : readOwnPages(homepageUrl),
    options.pageSpeed === false ? Promise.resolve(null) : runPageSpeed(homepageUrl),
  ]);
  const readPages = stored ? pageRows : (own?.pages ?? []).map((page) => ({ url: page.finalUrl, title: page.title, h1: page.h1, statusCode: page.statusCode }));
  const failed = stored ? await brokenInLastCheck(websiteId) : (own?.failures ?? []).filter((failure) => BROKEN_REASON.test(failure.reason)).map((failure) => failure.url);
  const broken = (await stillBroken(failed)).map((page) => ({ ...page, title: null, h1: null }));
  const pageSpeed: PageSpeedMetrics | null = speed && speed.status === "ok" ? speed.metrics : null;
  const needs = new Set(options.deep);
  if (needs.has("no_faq") && !homepageLacksQuestions(homepageHtml, homepageUrl)) needs.delete("no_faq");
  const deep = needs.size > 0 ? await loadDeep({ websiteId, homepageUrl, homepageHtml, sitemapPages: sitemap.pages, kinds: needs, now }) : null;

  return {
    website,
    articleTitles: articleRows.map((row) => row.title).filter(Boolean),
    speedNote: speedNoteOf(speed),
    snapshot: {
      homepageUrl,
      homepageHtml,
      website: {
        industry: website.industry,
        description: website.description,
        country: website.country,
        language: website.language,
        siteLanguages: Array.isArray(website.siteLanguages) ? website.siteLanguages : [],
        services: strings(website.services),
        blogUrl: website.blogUrl,
      },
      pages: [...readPages, ...broken],
      posts: postRows,
      sitemap: sitemap.blog,
      coverage: coverageOf({ stored, own, sitemap }),
      pageSpeed,
      deep,
      mobileRender: null,
      now,
    },
  };
}
