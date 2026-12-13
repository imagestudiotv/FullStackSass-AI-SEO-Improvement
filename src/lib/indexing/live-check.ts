import * as cheerio from "cheerio";
import { and, eq, gte, inArray, isNull, not, sql } from "drizzle-orm";

import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { fetchWithinScope, type VerifyDeps } from "@/lib/articles/link-verify";
import { customerTitleSql, heldFromCustomerSql, nothingToShowSql } from "@/lib/articles/review";
import { extractLocs, isSitemapIndex, isUsefulPath } from "@/lib/backlinks/sitemap";
import { db } from "@/lib/db";
import { articles, sitePosts, websites } from "@/lib/db/schema";

import {
  blogIndexLinks,
  FEED_PATHS,
  feedLinks,
  fingerprint,
  fingerprintMatches,
  internalLinks,
  normText,
  pageText,
  parseFeed,
} from "./live-discovery";

/**
 * "Is it live yet?" - finding the articles that went live without RepGet
 * being told (client, 2026-12-08: "SpeedyIndex shows nothing / no indexed
 * links").
 *
 * Google indexing (lib/indexing/run.ts) sends an article once it has a
 * first_live_at, and that was set only when WordPress reported "publish"
 * back. Two kinds of live article never had one:
 *   - imagestudio.com receives DRAFTS, and the owner publishes them by hand
 *     in WordPress: the plugin never reports that, so the published posts
 *     stayed "draft" here;
 *   - Free users who copy an article into a site that is not connected at
 *     all (with the "Powered by RepGet" credit).
 *
 * Once a day (inngest/functions/find-live-articles.ts) every delivered
 * article of the last LIVE_CHECK_DAYS without a first_live_at is looked for
 * on its website:
 *   1. the address we already know (published_url: a delivered post's
 *      permalink, or WordPress's /?p=<id>, which redirects to the permalink
 *      once the post is published; a draft answers 404);
 *   2. the site's own list of posts RepGet already reads (site_posts), at
 *      no request at all;
 *   3. the site's sitemaps: robots.txt "Sitemap:" lines, the stored sitemap,
 *      /sitemap.xml, /sitemap_index.xml, /wp-sitemap.xml (index files
 *      followed, newest post sitemaps first), matched by the article's slug
 *      or a slug made from its title; failing that, the few newest pages the
 *      sitemap lists since the article was written (an article copied by
 *      hand under a new title - and so a new slug - on a Free user's own
 *      site, with the "Powered by RepGet" credit).
 * A candidate counts only when the page itself confirms it (confirmLive):
 * a real page on the website's own host (or its www twin), not a preview or
 * draft address, not noindex, whose H1 or title is the article's title, or
 * which carries most of the article's section headings. The address is then
 * stored with first_live_at, and the indexing job queues it like any other
 * live article. With `discover` (the Free waiting-article check), the
 * site's feed, blog index and home page links are read as well
 * (live-discovery.ts), and a page also confirms by the article's opening
 * paragraphs (its text fingerprint), so an edited title is still found.
 * The customer can also paste the address themselves
 * (live-link-actions.ts), checked the same way.
 *
 * Polite and cheap: every request goes through the SSRF-safe layer
 * (fetchWithinScope -> fetchPage -> safeFetch: public addresses only, every
 * redirect hop checked, never off the site), 8 s per request, bodies cut at
 * a limit, and LIVE_CHECK_LIMITS bounds the requests per website per day.
 */

export const LIVE_CHECK_DAYS = 60;

export const LIVE_CHECK_LIMITS = {
  /** Websites looked at per daily run; more are picked at random each day. */
  sites: 150,
  /** Articles looked for per website, newest first. */
  articlesPerSite: 30,
  /** Stored addresses fetched per website. */
  knownUrls: 5,
  /** Sitemap documents read per website (robots.txt not counted). */
  sitemapFiles: 8,
  /** Addresses kept from a website's sitemaps. */
  sitemapUrls: 20_000,
  /** Candidate pages fetched to confirm, per website and per article. */
  pagesPerSite: 6,
  candidatesPerArticle: 2,
  /**
   * Pages fetched per website that match no slug, but that its sitemap says
   * changed after the article was written: an article copied by hand under
   * a new title (and so a new slug). Each is checked against every article
   * still looked for.
   */
  freshPages: 3,
};

/** Enough of an article page for its head, H1 and headings. */
const PAGE_BYTES = 768 * 1024;
/** A sitemap larger than this is cut; its complete entries are still read. */
const SITEMAP_BYTES = 5_000_000;

export type LiveArticle = { id: string; title: string; slug: string | null; publishedUrl: string | null; /** ISO time: a recent page in a sitemap may be it. */ createdAt: string };
export type LiveSite = { websiteId: string; url: string; domain: string; sitemapUrl: string | null; articles: LiveArticle[] };
/** feed / blog_index / homepage: found by the discovery pass (checkSite with discover, lib/indexing/live-discovery.ts). */
export type FoundVia = "published_url" | "site_posts" | "sitemap" | "customer" | "feed" | "blog_index" | "homepage";
export type Found = { articleId: string; url: string; via: FoundVia };

/* ------------------------------------------------------------------------ */
/* Words, slugs and titles                                                  */
/* ------------------------------------------------------------------------ */

/** Lower case, accents dropped, anything but letters and digits a single space (lib/indexing/live-discovery.ts). */
export { normText };

const words = (text: string) => normText(text).split(" ").filter(Boolean);

/** The slug WordPress would make from a title (accents dropped, as WordPress does). */
export function slugFromTitle(title: string): string | null {
  const slug = words(title).join("-").replace(/[^a-z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
  return slug || null;
}

/** The last path segment of an address, decoded and lower case, without .html; null for the home page. */
export function urlSlug(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const segments = parsed.pathname.split("/").filter(Boolean);
  const last = segments.at(-1);
  if (!last) return null;
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    // Kept as it is.
  }
  return decoded.toLowerCase().replace(/\.(html?|php|aspx?)$/, "") || null;
}

/** Words an SEO plugin drops from a slug, in the site languages; and anything of two letters or fewer. */
const SLUG_STOP_WORDS = new Set(
  "the and for how with your you what why are from into our this that when who will can not but its was has have about than then them they which while best guide".split(" ")
    .concat("del della delle dei per con una uno los las por para que como les des pour avec une dans und der die das mit für ein eine pentru sau cum din care".split(" ")),
);
const tokens = (slug: string) => slug.split(/[-_]+/).filter((token) => token.length > 2 && !SLUG_STOP_WORDS.has(token));

/**
 * Does an address's last segment look like one of these slugs? Exact, or
 * with WordPress's "-2" for a duplicate, or nearly the same words (a slug
 * shortened by an SEO plugin dropping stop words, or one word edited) - but
 * only for slugs of three meaningful words or more, and the page itself must still
 * confirm it (confirmLive), so a near miss costs one request, never a wrong
 * article.
 */
export function slugMatches(segment: string | null, wanted: readonly (string | null)[]): "exact" | "near" | null {
  if (!segment) return null;
  let near = false;
  for (const slug of wanted) {
    if (!slug) continue;
    if (segment === slug || new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d{1,2}$`).test(segment)) return "exact";
    const a = new Set(tokens(slug));
    const b = new Set(tokens(segment));
    if (a.size < 3 || b.size < 2) continue;
    const common = [...a].filter((token) => b.has(token)).length;
    if (common >= Math.max(3, Math.ceil(a.size * 0.7)) && common >= Math.ceil(b.size * 0.8)) near = true;
  }
  return near ? "near" : null;
}

/**
 * Is this page title the article's title? The same words; or the article's
 * whole title inside a longer one ("Title | Site name"); or nearly all of its
 * words (a word or two edited by hand). Short titles must match exactly: two
 * or three common words prove nothing.
 */
export function titleMatches(articleTitle: string, pageTitle: string | null | undefined): boolean {
  if (!pageTitle) return false;
  const a = normText(articleTitle);
  const b = normText(pageTitle);
  if (!a || !b) return false;
  if (a === b) return true;
  const aw = a.split(" ");
  const bw = b.split(" ");
  if (aw.length >= 4 && ` ${b} `.includes(` ${a} `)) return true;
  if (aw.length < 5) return false;
  const pool = new Set(bw);
  const common = aw.filter((word) => pool.has(word)).length;
  return common / aw.length >= 0.85 && common / bw.length >= 0.6;
}

export type PageFacts = {
  titles: string[];
  headings: string[];
  noindex: boolean;
  canonical: string | null;
  /** The page's paragraph text, for the article's text fingerprint (live-discovery.ts). */
  text?: string;
  /**
   * A list of posts (a blog index, an archive, a category), not one post: it
   * may show an article's title and opening text, but it is never where the
   * article lives (isListingPage).
   */
  listing?: boolean;
};

/** Body classes of a WordPress-style list of posts (a single post has "single"). */
const LISTING_BODY_CLASS = /(^|\s)(blog|archive|category|tag|author|date|search|search-results|paged)(\s|$)/;

/**
 * A page listing several posts rather than being one: its body class says so
 * (WordPress: "blog", "archive"... and not "single"), or three or more of its
 * main headings link to other pages - the post titles of a list. A page that
 * calls itself an article (og:type article) is never one: a related-posts box
 * under a real post must not hide it.
 */
export function isListingPage($: cheerio.CheerioAPI): boolean {
  if (($('meta[property="og:type"]').attr("content") ?? "").trim().toLowerCase() === "article") return false;
  const bodyClass = $("body").attr("class") ?? "";
  if (LISTING_BODY_CLASS.test(bodyClass) && !/(^|\s)single(-post)?(\s|$)/.test(bodyClass)) return true;
  return $("h1 a[href], h2 a[href]").length >= 3;
}

/** What a page says about itself: its titles, headings, robots and canonical address. */
export function readPage(html: string, robotsTag?: string | null): PageFacts {
  const $ = cheerio.load(html);
  const clean = (text: string) => text.replace(/\s+/g, " ").trim();
  const titles = [
    ...$("h1").toArray().map((el) => clean($(el).text())),
    clean($('meta[property="og:title"]').attr("content") ?? ""),
    clean($("title").first().text()),
  ].filter(Boolean);
  const headings = $("h2, h3").toArray().map((el) => clean($(el).text())).filter(Boolean);
  const metaRobots = $('meta[name="robots"], meta[name="googlebot"]')
    .toArray()
    .map((el) => $(el).attr("content") ?? "")
    .join(",");
  const noindex = /\bnoindex\b|\bnone\b/i.test(metaRobots) || /\bnoindex\b|\bnone\b/i.test(robotsTag ?? "");
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || null;
  return { titles, headings, noindex, canonical, text: pageText(html), listing: isListingPage($) };
}

/** The article's own section headings, from its HTML. */
export function articleHeadings(html: string | null): string[] {
  if (!html) return [];
  const $ = cheerio.load(`<div>${html}</div>`);
  return $("h2").toArray().map((el) => $(el).text().replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** What a page is compared with: the article's title, its section headings and, when known, its text fingerprint. */
export type ArticleFacts = { title: string; headings: string[]; /** live-discovery.ts fingerprint(): its opening paragraphs. */ fingerprint?: string[] };

/**
 * Is this page the article? Its H1, og:title or title is the article's title;
 * or, for a title edited by hand, at least two section headings and most of
 * them (60 %) are on the page word for word; or its opening paragraphs are
 * (the text fingerprint, live-discovery.ts), for a title and headings both
 * edited.
 */
export function pageIsArticle(article: ArticleFacts, page: PageFacts): boolean {
  if (page.titles.some((title) => titleMatches(article.title, title))) return true;
  const wanted = [...new Set(article.headings.map(normText).filter((text) => text.split(" ").length >= 2))];
  if (wanted.length >= 2) {
    const present = new Set(page.headings.map(normText));
    const found = wanted.filter((heading) => present.has(heading)).length;
    if (found >= 2 && found / wanted.length >= 0.6) return true;
  }
  return fingerprintMatches(article.fingerprint, page.text);
}

/* ------------------------------------------------------------------------ */
/* Addresses                                                                */
/* ------------------------------------------------------------------------ */

/** Query parameters that only exist on previews, drafts and page builders. */
const PREVIEW_PARAMS = ["preview", "preview_id", "preview_nonce", "_ppp", "elementor-preview", "et_fb", "customize_changeset_uuid", "fl_builder", "ver_preview", "draft"];
/** Tracking parameters dropped from a stored address. */
const TRACKING_PARAM = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|ref)$/i;

/** A draft or preview address: what a published article never lives at. */
export function isPreviewUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return true;
  }
  if (PREVIEW_PARAMS.some((param) => parsed.searchParams.has(param))) return true;
  const path = parsed.pathname.toLowerCase();
  // WordPress admin and login; Ghost's /p/<uuid>/ draft previews; Shopify's preview themes.
  return /\/wp-(admin|login\.php)/.test(path) || /^\/p\/[0-9a-f-]{36}\/?$/.test(path) || parsed.searchParams.has("preview_theme_id");
}

/** The address as stored: no fragment, no tracking or preview parameters. */
export function cleanUrl(url: string): string {
  const parsed = new URL(url);
  parsed.hash = "";
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key) || PREVIEW_PARAMS.includes(key)) parsed.searchParams.delete(key);
  }
  return parsed.toString();
}

const isHome = (url: string) => {
  const parsed = new URL(url);
  return parsed.pathname.replace(/\/+$/, "") === "" && !parsed.search;
};

/* ------------------------------------------------------------------------ */
/* Confirming a page                                                        */
/* ------------------------------------------------------------------------ */

export type LiveVerdict =
  | { status: "live"; url: string }
  /** Not an address on the website's own host (or www twin). */
  | { status: "other_site" }
  /** A draft or preview address, or the home page. */
  | { status: "preview" }
  /** 404 / 410: not published (yet). */
  | { status: "missing" }
  /** No answer we can judge (timeout, 5xx, a firewall), or not a public address. */
  | { status: "unavailable" }
  | { status: "refused" }
  /** Not an HTML page. */
  | { status: "not_article" }
  | { status: "noindex" }
  /** A page, but not this article. */
  | { status: "mismatch" };

export type LiveCheckDeps = VerifyDeps & {
  /** Test seam: every page fetch. Defaults to fetchWithinScope. */
  fetch?: typeof fetchWithinScope;
};

/**
 * Is the article live at this address? Fetched within the website only, and
 * confirmed by the page itself. The address returned is where it lives: the
 * page's canonical address when that is on the site, else the address after
 * redirects, without tracking parameters.
 */
export async function confirmLive(
  url: string,
  scope: SiteScope,
  article: ArticleFacts,
  deps: LiveCheckDeps = {},
): Promise<LiveVerdict> {
  const verdict = await confirmAny(url, scope, [{ id: "", ...article }], deps);
  return verdict.status === "live" ? { status: "live", url: verdict.url } : verdict;
}

/** No canonical, or one naming this same page (www, query and trailing slash aside). */
function canonicalIsPage(canonical: string | null, pageUrl: string): boolean {
  if (!canonical) return true;
  try {
    const a = new URL(canonical, pageUrl);
    const b = new URL(pageUrl);
    const host = (url: URL) => url.hostname.replace(/^www\./i, "").toLowerCase();
    const path = (url: URL) => url.pathname.replace(/\/+$/, "") || "/";
    return host(a) === host(b) && path(a) === path(b);
  } catch {
    return true;
  }
}

/** confirmLive for one page and several articles: which of them (if any) the page is. */
export async function confirmAny(
  url: string,
  scope: SiteScope,
  candidates: (ArticleFacts & { id: string })[],
  deps: LiveCheckDeps = {},
): Promise<Exclude<LiveVerdict, { status: "live" }> | { status: "live"; url: string; articleId: string }> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return { status: "other_site" };
  }
  if (!inScope(parsed, scope)) return { status: "other_site" };
  if (isPreviewUrl(parsed.toString()) || isHome(parsed.toString())) return { status: "preview" };

  const fetchPage = deps.fetch ?? fetchWithinScope;
  // Fetched without tracking parameters: the address stored is the one checked.
  const result = await fetchPage(cleanUrl(parsed.toString()), scope, { maxBytes: PAGE_BYTES, readBody: (type) => /html/i.test(type) }, deps);
  if (!result.ok) {
    if (result.status === "missing") return { status: "missing" };
    if (result.status === "rejected") return { status: "refused" };
    return { status: "unavailable" };
  }
  if (isPreviewUrl(result.finalUrl) || isHome(result.finalUrl)) return { status: "preview" };
  if (result.body === null) return { status: "not_article" };

  const page = readPage(result.body, result.robotsTag);
  if (page.noindex) return { status: "noindex" };
  // A blog index or archive showing the post is not where it lives: never stored as its address.
  if (page.listing) return { status: "not_article" };
  /*
    The opening-text fingerprint only for a page that is its own canonical:
    one pointing elsewhere (a list, a copy) may share the text without being
    the article. Title and headings still match as before.
  */
  const own = canonicalIsPage(page.canonical, result.finalUrl);
  const match = candidates.find((article) => pageIsArticle(own ? article : { ...article, fingerprint: undefined }, page));
  if (!match) return { status: "mismatch" };

  let address = result.finalUrl;
  if (page.canonical) {
    try {
      const canonical = new URL(page.canonical, result.finalUrl).toString();
      if (inScope(canonical, scope) && !isHome(canonical) && !isPreviewUrl(canonical)) address = canonical;
    } catch {
      // The address after redirects, then.
    }
  }
  return { status: "live", url: cleanUrl(address), articleId: match.id };
}

/* ------------------------------------------------------------------------ */
/* Sitemaps                                                                 */
/* ------------------------------------------------------------------------ */

/** The Sitemap: lines of a robots.txt. */
export function robotsSitemaps(robots: string): string[] {
  return robots
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*sitemap\s*:\s*(\S+)/i)?.[1])
    .filter((value): value is string => Boolean(value));
}

/**
 * Children of a sitemap index in the order worth reading: post sitemaps
 * first (an article is a post, not a page or a product), then the most
 * recently changed, then the later files (WordPress and Yoast number them
 * oldest first).
 */
export function orderChildren(children: { loc: string; lastmod: string | null }[]): string[] {
  const postish = (loc: string) => (/post|article|blog|news/i.test(loc) && !/(page|product|categor|tag|author)[-_]?sitemap|sitemap[-_]?(page|product|categor|tag|author)/i.test(loc) ? 0 : 1);
  return children
    .map((child, index) => ({ ...child, index }))
    .sort((a, b) => postish(a.loc) - postish(b.loc) || (b.lastmod ?? "").localeCompare(a.lastmod ?? "") || b.index - a.index)
    .map((child) => child.loc);
}

/* ------------------------------------------------------------------------ */
/* One website                                                              */
/* ------------------------------------------------------------------------ */

export type SiteOutcome = { websiteId: string; found: Found[]; requests: number };

/**
 * The discovery pass's limits (checkSite with `discover`), per website and
 * run, on top of what the steps before it used: the home page, the feed
 * attempts, a blog index and the candidate pages together never pass
 * `requests`. Each request is cut at 8 s by fetchWithinScope.
 */
export const LIVE_DISCOVERY_LIMITS = {
  /** Every discovery request for one website: home page, feeds, blog index, candidate pages. */
  requests: 20,
  /** Feed addresses tried (announced ones, then FEED_PATHS); the first that parses is used. */
  feedAttempts: 4,
  /** Blog index pages tried; the first that answers is used. */
  blogIndexes: 2,
  /** Candidate pages fetched per article from what discovery found. */
  candidatesPerArticle: 2,
  /** Newest unmatched links (feed first, then blog index, then home page) checked against every article still missing. */
  freshPages: 4,
  /** A feed larger than this is cut; its complete items are still read. */
  feedBytes: 1_000_000,
};

/** What a page is compared with, read from the database only when a page needs confirming. */
async function factsOf(articleIds: string[]): Promise<Map<string, { headings: string[]; fingerprint: string[] }>> {
  if (articleIds.length === 0) return new Map();
  const rows = await db
    .select({
      id: articles.id,
      body: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'bodyHtml' else ${articles.bodyHtml} end)`,
    })
    .from(articles)
    .where(inArray(articles.id, articleIds));
  return new Map(rows.map((row) => [row.id, { headings: articleHeadings(row.body), fingerprint: fingerprint(row.body) }]));
}

export type CheckSiteOptions = {
  /**
   * Also look where a new post shows first - the RSS / Atom feed, the blog
   * index and the home page's newest links (live-discovery.ts) - once the
   * daily steps found nothing more. For the Free waiting-article check;
   * the daily run leaves it off and makes exactly the requests it always did.
   */
  discover?: boolean;
};

/** Looks for the website's articles on the website. Never throws for the site's answers. */
export async function checkSite(site: LiveSite, deps: LiveCheckDeps = {}, limits = LIVE_CHECK_LIMITS, options: CheckSiteOptions = {}): Promise<SiteOutcome> {
  const outcome: SiteOutcome = { websiteId: site.websiteId, found: [], requests: 0 };
  let scope: SiteScope;
  try {
    scope = siteScope({ url: site.url, domain: site.domain });
  } catch {
    return outcome;
  }
  const fetchPage = deps.fetch ?? fetchWithinScope;
  const remaining = new Map(site.articles.slice(0, limits.articlesPerSite).map((article) => [article.id, article]));
  const facts = await factsOf([...remaining.keys()]);
  const factsFor = (article: { id: string; title: string }): ArticleFacts & { id: string } => ({
    id: article.id,
    title: article.title,
    headings: facts.get(article.id)?.headings ?? [],
    // The opening-text fingerprint only in the Free flow's discovery pass (its switch): the daily check matches as it always did.
    fingerprint: options.discover ? (facts.get(article.id)?.fingerprint ?? []) : [],
  });
  const fetched = new Set<string>();
  const confirm = async (article: LiveArticle, url: string, via: FoundVia) => {
    fetched.add(url);
    outcome.requests += 1;
    const verdict = await confirmLive(url, scope, factsFor(article), deps);
    if (verdict.status !== "live") return false;
    outcome.found.push({ articleId: article.id, url: verdict.url, via });
    remaining.delete(article.id);
    return true;
  };

  // Candidates per article, best first, from the site's own post list and then its sitemaps (and discovery's sources).
  const candidates = new Map<string, { url: string; via: FoundVia; rank: number }[]>();
  const offer = (url: string, title: string | null, via: FoundVia) => {
    if (!inScope(url, scope) || isPreviewUrl(url)) return;
    const segment = urlSlug(url);
    for (const article of remaining.values()) {
      const byTitle = title ? titleMatches(article.title, title) : false;
      const bySlug = slugMatches(segment, [article.slug, slugFromTitle(article.title)]);
      if (!byTitle && !bySlug) continue;
      const list = candidates.get(article.id) ?? [];
      if (list.some((entry) => entry.url === url)) continue;
      list.push({ url, via, rank: byTitle || bySlug === "exact" ? 0 : 1 });
      candidates.set(article.id, list);
    }
  };
  const uncovered = () => [...remaining.keys()].some((id) => !(candidates.get(id) ?? []).some((entry) => entry.rank === 0));

  /* The daily steps, exactly as they have always run. */
  const daily = async () => {
    // 1. The address we already know. A WordPress draft's preview address is tried without its preview parameters.
    let known = 0;
    for (const article of [...remaining.values()]) {
      if (known >= limits.knownUrls) break;
      if (!article.publishedUrl || !/^https?:\/\//i.test(article.publishedUrl)) continue;
      let url: string;
      try {
        url = cleanUrl(article.publishedUrl);
      } catch {
        continue;
      }
      if (!inScope(url, scope) || isHome(url)) continue;
      known += 1;
      await confirm(article, url, "published_url");
    }
    if (remaining.size === 0) return;

    // 2. site_posts: read daily from a WordPress site's public API, no request needed.
    const listed = await db.select({ url: sitePosts.url, title: sitePosts.title }).from(sitePosts).where(eq(sitePosts.websiteId, site.websiteId));
    for (const post of listed) offer(post.url, post.title, "site_posts");

    // 3. Sitemaps, only while some article still has no candidate.
    const oldest = Math.min(...[...remaining.values()].map((article) => Date.parse(article.createdAt) || Date.now()));
    const fresh: { url: string; at: number }[] = [];
    if (uncovered()) {
      const queue: string[] = [];
      const seen = new Set<string>();
      const push = (url: string | null) => {
        if (!url) return;
        try {
          const absolute = new URL(url, scope.origin).toString();
          if (inScope(absolute, scope) && !seen.has(absolute) && !/\.gz$/i.test(new URL(absolute).pathname)) {
            seen.add(absolute);
            queue.push(absolute);
          }
        } catch {
          // Not an address.
        }
      };
      outcome.requests += 1;
      const robots = await fetchPage(`${scope.origin}/robots.txt`, scope, { maxBytes: 64 * 1024, readBody: () => true }, deps);
      if (robots.ok && robots.body && !/<html/i.test(robots.body.slice(0, 500))) robotsSitemaps(robots.body).forEach(push);
      push(site.sitemapUrl);
      for (const path of ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"]) push(`${scope.origin}${path}`);

      let files = 0;
      let urls = 0;
      while (queue.length > 0 && files < limits.sitemapFiles && urls < limits.sitemapUrls && uncovered()) {
        const next = queue.shift()!;
        files += 1;
        outcome.requests += 1;
        const doc = await fetchPage(next, scope, { maxBytes: SITEMAP_BYTES, readBody: () => true }, deps);
        if (!doc.ok || !doc.body || !/<(urlset|sitemapindex)\b/i.test(doc.body)) continue;
        const entries = extractLocs(doc.body);
        if (isSitemapIndex(doc.body)) {
          // Children go first: the post sitemaps are where articles are.
          const children = orderChildren(entries);
          for (const child of children.reverse()) {
            try {
              const absolute = new URL(child, scope.origin).toString();
              if (inScope(absolute, scope) && !seen.has(absolute) && !/\.gz$/i.test(new URL(absolute).pathname)) {
                seen.add(absolute);
                queue.unshift(absolute);
              }
            } catch {
              // Skipped.
            }
          }
          continue;
        }
        for (const entry of entries) {
          if (urls >= limits.sitemapUrls) break;
          urls += 1;
          offer(entry.loc, null, "sitemap");
          const at = entry.lastmod ? Date.parse(entry.lastmod) : Number.NaN;
          if (at >= oldest - 24 * 3_600_000 && inScope(entry.loc, scope) && !isPreviewUrl(entry.loc) && !isHome(entry.loc)) {
            try {
              if (isUsefulPath(new URL(entry.loc).pathname)) fresh.push({ url: entry.loc, at });
            } catch {
              // Not an address.
            }
          }
        }
      }
    }

    // 4. Each candidate confirmed by the page itself.
    let pages = 0;
    for (const article of [...remaining.values()]) {
      const list = (candidates.get(article.id) ?? []).sort((a, b) => a.rank - b.rank).slice(0, limits.candidatesPerArticle);
      for (const candidate of list) {
        if (pages >= limits.pagesPerSite) return;
        pages += 1;
        if (await confirm(article, candidate.url, candidate.via)) break;
      }
    }

    // 5. Still missing: the newest pages the sitemap lists since the article was written (a new title, a new slug),
    //    each checked against every article still looked for.
    let freshFetched = 0;
    for (const entry of fresh.sort((a, b) => b.at - a.at)) {
      if (remaining.size === 0 || freshFetched >= limits.freshPages) break;
      if (fetched.has(entry.url)) continue;
      fetched.add(entry.url);
      freshFetched += 1;
      outcome.requests += 1;
      const verdict = await confirmAny(entry.url, scope, [...remaining.values()].map(factsFor), deps);
      if (verdict.status !== "live") continue;
      outcome.found.push({ articleId: verdict.articleId, url: verdict.url, via: "sitemap" });
      remaining.delete(verdict.articleId);
    }
  };

  /*
    Discovery (Free waiting articles, live-discovery.ts): where a new post
    shows first. One budget for every request it makes, one at a time.
  */
  const discover = async () => {
    const budget = LIVE_DISCOVERY_LIMITS;
    let spent = 0;
    const get = async (url: string, maxBytes: number, readBody: (type: string) => boolean) => {
      if (spent >= budget.requests) return null;
      spent += 1;
      outcome.requests += 1;
      fetched.add(url);
      return fetchPage(url, scope, { maxBytes, readBody }, deps);
    };
    /** Newest-first addresses no article matched by slug or title: each checked against every article still missing. */
    const pool: { url: string; via: FoundVia }[] = [];
    const remember = (url: string, via: FoundVia) => {
      if (!pool.some((entry) => entry.url === url)) pool.push({ url, via });
    };

    const home = await get(`${scope.origin}/`, PAGE_BYTES, (type) => /html/i.test(type));
    const homeHtml = home?.ok && home.body ? home.body : null;
    const homeUrl = home?.ok ? home.finalUrl : `${scope.origin}/`;
    if (homeHtml && !inScope(homeUrl, scope)) return;

    // (a) The feed: announced on the home page, else the usual addresses. The first that parses is read.
    const feeds = [...(homeHtml ? feedLinks(homeHtml, homeUrl) : []), ...FEED_PATHS.map((path) => `${scope.origin}${path}`)]
      .filter((url, index, all) => inScope(url, scope) && all.indexOf(url) === index)
      .slice(0, budget.feedAttempts);
    for (const url of feeds) {
      const doc = await get(url, budget.feedBytes, () => true);
      if (!doc) break;
      if (!doc.ok || !doc.body) continue;
      const items = parseFeed(doc.body, doc.finalUrl);
      if (!items) continue;
      for (const item of items) {
        if (!inScope(item.url, scope) || isPreviewUrl(item.url) || isHome(item.url)) continue;
        offer(item.url, item.title, "feed");
        remember(item.url, "feed");
      }
      break;
    }

    // (b) The blog index: the home page's link to it, else /blog.
    if (uncovered()) {
      const indexes = [...(homeHtml ? blogIndexLinks(homeHtml, homeUrl, scope) : []), `${scope.origin}/blog`]
        .filter((url, index, all) => all.indexOf(url) === index && !fetched.has(url))
        .slice(0, budget.blogIndexes);
      for (const url of indexes) {
        const page = await get(url, PAGE_BYTES, (type) => /html/i.test(type));
        if (!page) break;
        if (!page.ok || !page.body) continue;
        const links = internalLinks(page.body, page.finalUrl, scope);
        if (links.length === 0) continue;
        for (const link of links) {
          offer(link.url, link.text || null, "blog_index");
          remember(link.url, "blog_index");
        }
        break;
      }
    }

    // (c) The home page's own newest links.
    if (homeHtml) {
      for (const link of internalLinks(homeHtml, homeUrl, scope)) {
        offer(link.url, link.text || null, "homepage");
        remember(link.url, "homepage");
      }
    }

    // Candidates matched by slug or title, confirmed by the page.
    for (const article of [...remaining.values()]) {
      const list = (candidates.get(article.id) ?? [])
        .filter((candidate) => !fetched.has(candidate.url))
        .sort((a, b) => a.rank - b.rank)
        .slice(0, budget.candidatesPerArticle);
      for (const candidate of list) {
        if (spent >= budget.requests) return;
        spent += 1;
        if (await confirm(article, candidate.url, candidate.via)) break;
      }
    }

    // Still missing: the newest links, each checked against every article (a new title, a new slug: the fingerprint).
    let freshFetched = 0;
    for (const entry of pool) {
      if (remaining.size === 0 || freshFetched >= budget.freshPages || spent >= budget.requests) break;
      if (fetched.has(entry.url)) continue;
      fetched.add(entry.url);
      freshFetched += 1;
      spent += 1;
      outcome.requests += 1;
      const verdict = await confirmAny(entry.url, scope, [...remaining.values()].map(factsFor), deps);
      if (verdict.status !== "live") continue;
      outcome.found.push({ articleId: verdict.articleId, url: verdict.url, via: entry.via });
      remaining.delete(verdict.articleId);
    }
  };

  await daily();
  if (options.discover && remaining.size > 0) await discover();
  return outcome;
}

/* ------------------------------------------------------------------------ */
/* The daily run                                                            */
/* ------------------------------------------------------------------------ */

/** Delivered states an article can be live in without RepGet knowing. */
export const LIVE_CHECK_STATUSES = ["draft", "scheduled", "published"];

/**
 * The websites with delivered articles of the last LIVE_CHECK_DAYS that have
 * no first_live_at, newest articles first. Over LIMITS.sites, a random
 * selection: each website gets its turn over a few days.
 */
export async function pendingLiveChecks(now: Date = new Date(), limits = LIVE_CHECK_LIMITS): Promise<LiveSite[]> {
  const since = new Date(now.getTime() - LIVE_CHECK_DAYS * 24 * 3_600_000);
  const rows = await db
    .select({
      id: articles.id,
      websiteId: articles.websiteId,
      title: sql<string>`${customerTitleSql}`,
      slug: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'slug' else ${articles.slug} end)`,
      publishedUrl: articles.publishedUrl,
      createdAt: articles.createdAt,
      url: websites.url,
      domain: websites.domain,
      sitemapUrl: websites.sitemapUrl,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(
      and(
        isNull(articles.firstLiveAt),
        inArray(articles.status, LIVE_CHECK_STATUSES),
        sql`${articles.bodyHtml} is not null`,
        gte(articles.createdAt, since),
        not(nothingToShowSql),
      ),
    )
    .orderBy(sql`${articles.createdAt} desc`)
    .limit(20_000);

  const sites = new Map<string, LiveSite>();
  for (const row of rows) {
    const site = sites.get(row.websiteId) ?? { websiteId: row.websiteId, url: row.url, domain: row.domain, sitemapUrl: row.sitemapUrl, articles: [] };
    if (site.articles.length < limits.articlesPerSite) site.articles.push({ id: row.id, title: row.title, slug: row.slug, publishedUrl: row.publishedUrl, createdAt: row.createdAt.toISOString() });
    sites.set(row.websiteId, site);
  }
  const all = [...sites.values()];
  if (all.length <= limits.sites) return all;
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all.slice(0, limits.sites);
}

/**
 * Records an article as live at this address: published_url and
 * first_live_at, so the indexing job (queueNewlyLive) sends it. Only once:
 * an article already known to be live is left as it is. The article's status
 * is not changed - what WordPress stores is WordPress's to report, and
 * servedStatus already shows an article with an address and a first-live
 * date as published.
 */
export async function markLive(found: { articleId: string; websiteId: string; url: string }, now: Date = new Date()): Promise<boolean> {
  const rows = await db
    .update(articles)
    .set({ publishedUrl: found.url, firstLiveAt: now })
    .where(and(eq(articles.id, found.articleId), eq(articles.websiteId, found.websiteId), isNull(articles.firstLiveAt)))
    .returning({ id: articles.id });
  return rows.length > 0;
}

/** Checks a batch of websites side by side (different hosts), and records what was found. */
export async function checkSites(
  sites: LiveSite[],
  deps: LiveCheckDeps = {},
  now: Date = new Date(),
  options: CheckSiteOptions = {},
): Promise<{ sites: number; found: number; requests: number }> {
  const outcomes = await Promise.all(
    sites.map((site) =>
      checkSite(site, deps, LIVE_CHECK_LIMITS, options).catch((error) => {
        console.error("[live-check] website check failed", site.websiteId, error);
        return { websiteId: site.websiteId, found: [], requests: 0 } as SiteOutcome;
      }),
    ),
  );
  let found = 0;
  let requests = 0;
  for (const outcome of outcomes) {
    requests += outcome.requests;
    for (const hit of outcome.found) {
      if (await markLive({ articleId: hit.articleId, websiteId: outcome.websiteId, url: hit.url }, now)) found += 1;
    }
  }
  return { sites: sites.length, found, requests };
}
