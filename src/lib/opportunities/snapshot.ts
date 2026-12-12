import "server-only";

import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "@/lib/db";
import { articles, crawls, pages, sitePosts, websites } from "@/lib/db/schema";
import { safeFetch } from "@/lib/net/safe-fetch";
import { runPageSpeed, type PageSpeedMetrics } from "@/lib/site-intel/pagespeed";
import { CRAWLER_USER_AGENT } from "@/lib/websites/crawl";

import type { SiteSnapshot } from "./detect/rules";

/**
 * Everything the rules look at for one website, read in one go: the website's
 * profile, its latest crawl's pages, its WordPress posts, a fresh fetch of
 * its homepage (the raw HTML: forms, widgets, scripts), the blog part of its
 * sitemap and - when the key is set - PageSpeed on a phone. A part that
 * cannot be read is left empty; the rules that need it stay quiet.
 */

export type LoadedSite = {
  website: typeof websites.$inferSelect;
  crawlCompleted: boolean;
  snapshot: SiteSnapshot;
  /** Titles of articles RepGet wrote for this website, for the blog preview. */
  articleTitles: string[];
};

const BLOG_LIKE = /\/(blog|news|articles?|articoli|notizie|noticias|actualites|aktuelles|stiri|magazine|journal|insights|\d{4}\/\d{2})\//i;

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

async function blogSitemap(website: { url: string; sitemapUrl: string | null }): Promise<{ url: string; lastmod: Date | null }[]> {
  let root: string;
  try {
    root = website.sitemapUrl || new URL("/sitemap.xml", website.url).toString();
  } catch {
    return [];
  }
  const xml = await fetchText(root, 3_000_000);
  if (!xml) return [];
  const top = parseSitemap(xml);
  const entries = top.urls.filter((entry) => BLOG_LIKE.test(entry.url));
  // A sitemap index: only its post / blog / news children (WordPress, Yoast, Rank Math name them so); all their entries are posts.
  for (const child of top.children.filter((loc) => /post|blog|news|article/i.test(loc)).slice(0, 2)) {
    const childXml = await fetchText(child, 3_000_000);
    if (childXml) entries.push(...parseSitemap(childXml).urls);
  }
  return entries.slice(0, 2000);
}

export async function loadSite(websiteId: string, options: { pageSpeed?: boolean; now?: Date } = {}): Promise<LoadedSite | null> {
  const now = options.now ?? new Date();
  const [website] = await db.select().from(websites).where(eq(websites.id, websiteId)).limit(1);
  if (!website) return null;
  const [[crawl], pageRows, postRows, articleRows] = await Promise.all([
    db.select({ status: crawls.status }).from(crawls).where(eq(crawls.websiteId, websiteId)).orderBy(desc(crawls.startedAt)).limit(1),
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
  const [homepageHtml, sitemap, speed] = await Promise.all([
    fetchText(homepageUrl, 2_500_000),
    blogSitemap(website),
    options.pageSpeed === false ? Promise.resolve(null) : runPageSpeed(homepageUrl),
  ]);
  const pageSpeed: PageSpeedMetrics | null = speed && speed.status === "ok" ? speed.metrics : null;

  return {
    website,
    crawlCompleted: crawl?.status === "completed",
    articleTitles: articleRows.map((row) => row.title).filter(Boolean),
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
      pages: pageRows,
      posts: postRows,
      sitemap,
      pageSpeed,
      mobileRender: null,
      now,
    },
  };
}
