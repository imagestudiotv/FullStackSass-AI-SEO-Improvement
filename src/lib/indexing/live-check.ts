import * as cheerio from "cheerio";
import { and, eq, gte, inArray, isNotNull, isNull, not, or, sql, type SQL } from "drizzle-orm";

import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { fetchWithinScope, type VerifyDeps } from "@/lib/articles/link-verify";
import { customerTitleSql, heldFromCustomerSql, nothingToShowSql, takenOfflineSql } from "@/lib/articles/review";
import { extractLocs, isSitemapIndex, isUsefulPath } from "@/lib/backlinks/sitemap";
import { db } from "@/lib/db";
import { articles, sitePosts, websites } from "@/lib/db/schema";
import { recordPipelineEvent } from "@/lib/pipeline-events";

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
 * Once a day (inngest/functions/find-live-articles.ts) every website's
 * articles that may be live without RepGet knowing (pendingLiveChecks) are
 * looked for on it:
 *   1. the address we already know (published_url: a delivered post's
 *      permalink, or WordPress's /?p=<id>, which redirects to the permalink
 *      once the post is published; a draft answers 404). The newest first,
 *      the older ones in turn, some each day (dailyShare);
 *   2. the site's own list of posts RepGet already reads (site_posts, every
 *      content type), at no request at all: by the exact address first, then
 *      the WordPress post id, then the title or slug. The list can be a day or
 *      two old, so a post missing from it proves nothing;
 *   3. the site's sitemaps: robots.txt "Sitemap:" lines, the stored sitemap,
 *      /sitemap.xml, /sitemap_index.xml, /wp-sitemap.xml (index files
 *      followed, newest post sitemaps first), matched by the article's slug
 *      or a slug made from its title; failing that, the few newest pages the
 *      sitemap lists since the article was written (an article copied by
 *      hand under a new title - and so a new slug - on a Free user's own
 *      site, with the "Powered by RepGet" credit).
 *   4. where a new post shows first: the site's feed, blog index and home
 *      page links (live-discovery.ts), for a website with a recent article
 *      (and, with a larger allowance, in the Free waiting-article check).
 * A candidate counts only when the page itself confirms it (confirmLive):
 * a real page on the website's own host (or its www twin), not a preview or
 * draft address, not noindex, not a list of posts, and
 *   - its H1 or title is the article's title, or
 *   - it carries most of the article's section headings, or
 *   - its opening paragraphs (the text fingerprint), or
 *   - it is the very WordPress post RepGet delivered (isDeliveredPost), so an
 *     owner who rewrote all three is still found.
 * The address is then stored with first_live_at, and the indexing job queues
 * it like any other live article. The customer can also paste the address
 * themselves (live-link-actions.ts), and the WordPress plugin can report it
 * (lib/plugin/post-status.ts): both are checked the same way.
 *
 * Polite and cheap: every request goes through the SSRF-safe layer
 * (fetchWithinScope -> fetchPage -> safeFetch: public addresses only, every
 * redirect hop checked, never off the site), 8 s per request, bodies cut at
 * a limit, and LIVE_CHECK_LIMITS bounds the requests per website per day and
 * the time spent on it.
 */

/** How long an article is looked for after it was written, or the team approved it, whichever is later. */
export const LIVE_CHECK_DAYS = 60;

/**
 * And one that was DELIVERED, after it was written: it waits in the website's
 * own CMS as a draft, and the owner may publish it months later. Looking costs
 * one request on its turn.
 */
export const LIVE_CHECK_DELIVERED_DAYS = 365;

/** A website with an article newer than this also has its feed, blog index and home page read. */
export const LIVE_DISCOVER_DAYS = 30;

export const LIVE_CHECK_LIMITS = {
  /** Websites looked at per daily run; more are picked at random each day. */
  sites: 150,
  /** Articles looked for per website and day: the newest, and the older ones in turn (dailyShare). */
  articlesPerSite: 40,
  /** Stored addresses fetched per website and day, shared out the same way. */
  knownUrls: 12,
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
  /** No new request for a website after this long: a slow site never holds up the others in its step. */
  siteMs: 120_000,
};

/**
 * The day's share of a newest-first list that is longer than the limit: half
 * the places to the newest, the rest to the older ones in turn, so each is
 * reached within a few days instead of never.
 */
export function dailyShare<T>(list: readonly T[], limit: number, now: Date): T[] {
  if (list.length <= limit) return [...list];
  const newest = Math.ceil(limit / 2);
  const turns = limit - newest;
  const older = list.slice(newest);
  const start = (Math.floor(now.getTime() / (24 * 3_600_000)) * turns) % older.length;
  return [...list.slice(0, newest), ...Array.from({ length: turns }, (_, i) => older[(start + i) % older.length])];
}

/** Enough of an article page for its head, H1 and headings. */
const PAGE_BYTES = 768 * 1024;
/** A sitemap larger than this is cut; its complete entries are still read. */
const SITEMAP_BYTES = 5_000_000;

export type LiveArticle = {
  id: string;
  title: string;
  slug: string | null;
  publishedUrl: string | null;
  /** ISO time: a recent page in a sitemap may be it. */
  createdAt: string;
  /** The WordPress post RepGet delivered it as (deliveredPostIdSql), when it did. */
  postId?: string | null;
};
export type LiveSite = {
  websiteId: string;
  url: string;
  domain: string;
  sitemapUrl: string | null;
  articles: LiveArticle[];
  /** Has a recent article: also read its feed, blog index and home page (LIVE_DISCOVER_DAYS). */
  discover?: boolean;
};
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
  /**
   * When `listing` rests on linked headings alone: the page's one unlinked H1.
   * With the article's title in it, the page is the article and the links are
   * its related posts, not a list (confirmAny).
   */
  ownHeading?: string | null;
  /** The WordPress posts the page says it is (a single post names one). */
  postIds?: string[];
  /** It calls itself one article: og:type, a single post's body class, or Article structured data. */
  articleLike?: boolean;
  /** A password form stands in front of the text: not public. */
  locked?: boolean;
};

/** Body classes of a WordPress-style list of posts (a single post has "single"). */
const LISTING_BODY_CLASS = /(^|\s)(blog|archive|category|tag|author|date|search|search-results|paged)(\s|$)/;
/** Body classes of one post: WordPress core adds "single", "single-<type>" and "postid-<id>". */
const SINGLE_BODY_CLASS = /(^|\s)(single(-[a-z0-9_-]+)?|postid-\d+)(\s|$)/;
/** Where a post's page shows other posts: their linked titles do not make the page a list. */
const RELATED_BOX = 'aside, nav, footer, [class*="related"], [id*="related"]';

const calledArticle = ($: cheerio.CheerioAPI) => ($('meta[property="og:type"]').attr("content") ?? "").trim().toLowerCase() === "article";

function listingOf($: cheerio.CheerioAPI): "body_class" | "headings" | null {
  if (calledArticle($)) return null;
  const bodyClass = $("body").attr("class") ?? "";
  if (SINGLE_BODY_CLASS.test(bodyClass)) return null;
  if (LISTING_BODY_CLASS.test(bodyClass)) return "body_class";
  const linked = $("h1 a[href], h2 a[href]").filter((_, el) => $(el).closest(RELATED_BOX).length === 0);
  return linked.length >= 3 ? "headings" : null;
}

/**
 * A page listing several posts rather than being one: its body class says so
 * (WordPress: "blog", "archive"... and not "single"), or three or more of its
 * main headings link to other pages - the post titles of a list. A page that
 * calls itself an article (og:type article, a single post's body class) is
 * never one: a related-posts box under a real post must not hide it.
 */
export function isListingPage($: cheerio.CheerioAPI): boolean {
  return listingOf($) !== null;
}

/**
 * The WordPress post this page says it is: the body class "postid-<id>", the
 * shortlink "/?p=<id>" and the REST address ".../wp/v2/posts/<id>", which
 * WordPress puts on a single post's page and on no list.
 */
function postIdsOf($: cheerio.CheerioAPI): string[] {
  const ids = new Set<string>();
  for (const match of ($("body").attr("class") ?? "").matchAll(/(?:^|\s)postid-(\d+)(?=\s|$)/g)) ids.add(match[1]);
  const shortlink = $('link[rel="shortlink"]').attr("href")?.match(/[?&]p=(\d+)(?:&|#|$)/)?.[1];
  if (shortlink) ids.add(shortlink);
  $('link[rel="alternate"][type="application/json"]').each((_, el) => {
    const match = ($(el).attr("href") ?? "").match(/\/wp\/v2\/([a-z0-9_-]+)\/(\d+)\/?(?:[?#]|$)/i);
    if (match && !/^(categories|tags|users|media|comments)$/i.test(match[1])) ids.add(match[2]);
  });
  return [...ids];
}

const ARTICLE_TYPE = /"@type"\s*:\s*(?:\[[^\]]*)?"(?:Article|BlogPosting|NewsArticle|TechArticle|Report)"/;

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
  const listing = listingOf($);
  const h1 = $("h1").toArray().filter((el) => clean($(el).text()) !== "");
  const unlinked = h1.length === 1 && $(h1[0]).find("a[href]").length === 0 && $(h1[0]).closest("a[href]").length === 0;
  return {
    titles,
    headings,
    noindex,
    canonical,
    text: pageText(html),
    listing: listing !== null,
    ownHeading: listing === "headings" && unlinked ? clean($(h1[0]).text()) : null,
    postIds: postIdsOf($),
    articleLike:
      calledArticle($) ||
      SINGLE_BODY_CLASS.test($("body").attr("class") ?? "") ||
      $('script[type="application/ld+json"]').toArray().some((el) => ARTICLE_TYPE.test($(el).text())),
    locked: $(".post-password-required, form.post-password-form").length > 0,
  };
}

/** The article's own section headings, from its HTML. */
export function articleHeadings(html: string | null): string[] {
  if (!html) return [];
  const $ = cheerio.load(`<div>${html}</div>`);
  return $("h2").toArray().map((el) => $(el).text().replace(/\s+/g, " ").trim()).filter(Boolean);
}

/** What a page is compared with: the article's title, its section headings and, when known, its text fingerprint and WordPress post. */
export type ArticleFacts = {
  title: string;
  headings: string[];
  /** live-discovery.ts fingerprint(): its opening paragraphs. */
  fingerprint?: string[];
  /** The WordPress post RepGet delivered it as (LiveArticle.postId). */
  postId?: string | null;
};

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

/** The post an address asks WordPress for: /?p=<id>. */
export function askedPostId(url: string): string | null {
  try {
    const id = new URL(url).searchParams.get("p");
    return id && /^\d+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Is this page the very WordPress post RepGet delivered the article as? Proof
 * by itself, whatever its owner did to the text (on the site, not a list, not
 * noindex, not a preview and not the home page are confirmAny's to check):
 *   - the page says it is that post (postIdsOf); or
 *   - the site was asked for exactly that post, /?p=<id>, and sent the visitor
 *     on to a page of its own that calls itself an article. WordPress does so
 *     only for a published post: a draft, a deleted or an unknown one is a 404.
 * A page that names another post is never it, and one behind a password is not
 * public.
 */
export function isDeliveredPost(postId: string | null | undefined, page: PageFacts, asked: string, finalUrl: string): boolean {
  if (!postId || page.locked) return false;
  if (page.postIds?.length) return page.postIds.includes(postId);
  if (askedPostId(asked) !== postId || askedPostId(finalUrl) !== null || !page.articleLike) return false;
  return !/(^|[/_-])(404|not-?found|error)([/_-]|$)/i.test(new URL(finalUrl).pathname);
}

/* ------------------------------------------------------------------------ */
/* Addresses                                                                */
/* ------------------------------------------------------------------------ */

/** One address, however it is written: scheme, www, trailing slash and tracking aside. */
export function sameAddress(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const plain = (value: string) => {
    const url = new URL(cleanUrl(value));
    return `${url.hostname.replace(/^www\./i, "").toLowerCase()}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  };
  try {
    return plain(a) === plain(b);
  } catch {
    return false;
  }
}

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

/** The website's home page: never an article's address. */
export const isHome = (url: string) => {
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
  /*
    A blog index or archive showing the post is not where it lives: never
    stored as its address. Linked headings alone do not prove a list, though:
    under the article's own title as the one H1, they are its related posts.
  */
  const heading = page.ownHeading;
  const possible = page.listing ? candidates.filter((article) => heading && titleMatches(article.title, heading)) : candidates;
  if (possible.length === 0) return { status: "not_article" };
  /*
    The opening-text fingerprint only for a page that is its own canonical:
    one pointing elsewhere (a list, a copy) may share the text without being
    the article. Title and headings still match as before.
  */
  const own = canonicalIsPage(page.canonical, result.finalUrl);
  const match =
    possible.find((article) => isDeliveredPost(article.postId, page, parsed.toString(), result.finalUrl)) ??
    possible.find((article) => pageIsArticle(own ? article : { ...article, fingerprint: undefined }, page));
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

export type SiteOutcome = {
  websiteId: string;
  found: Found[];
  requests: number;
  /** Asked, and not one request got an answer to judge: nothing is known about its articles, which is not "not live". */
  unreadable?: boolean;
};

/** The pipeline event for such a check, once a website a day: Admin -> Websites says "unknown" by it (lib/admin/article-facts.ts). */
export const LIVE_LOOKUP_FAILED = "live_lookup_failed";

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
   * steps before it found nothing more. True: with the full allowance (the
   * Free waiting-article check). False: never. Left out (the daily run): for a
   * website with a recent article (LiveSite.discover), within LIVE_DISCOVERY_DAILY.
   */
  discover?: boolean;
  /** Decides whose turn it is (dailyShare). */
  now?: Date;
};

/** Discovery requests for one website in the daily run, on top of its other steps. */
export const LIVE_DISCOVERY_DAILY = 12;

/** Looks for the website's articles on the website. Never throws for the site's answers. */
export async function checkSite(site: LiveSite, given: LiveCheckDeps = {}, limits = LIVE_CHECK_LIMITS, options: CheckSiteOptions = {}): Promise<SiteOutcome> {
  const outcome: SiteOutcome = { websiteId: site.websiteId, found: [], requests: 0 };
  const now = options.now ?? new Date();
  const discoveryRequests = options.discover === false ? 0 : options.discover ? LIVE_DISCOVERY_LIMITS.requests : site.discover ? LIVE_DISCOVERY_DAILY : 0;
  // Every request goes through this one: past the website's time, none is made.
  const until = Date.now() + limits.siteMs;
  const send = given.fetch ?? fetchWithinScope;
  let asked = false;
  let answered = false;
  const fetchPage: typeof fetchWithinScope = async (...args) => {
    if (Date.now() > until) return { ok: false, status: "unavailable", reason: "the website's time for today is used" };
    asked = true;
    const result = await send(...args);
    // A 404 is an answer; a timeout, a 5xx and a firewall are not.
    if (result.ok || result.status === "missing") answered = true;
    return result;
  };
  const deps: LiveCheckDeps = { ...given, fetch: fetchPage };
  let scope: SiteScope;
  try {
    scope = siteScope({ url: site.url, domain: site.domain });
  } catch {
    return outcome;
  }
  const remaining = new Map(dailyShare(site.articles, limits.articlesPerSite, now).map((article) => [article.id, article]));
  const facts = await factsOf([...remaining.keys()]);
  const factsFor = (article: LiveArticle): ArticleFacts & { id: string } => ({
    id: article.id,
    title: article.title,
    headings: facts.get(article.id)?.headings ?? [],
    fingerprint: facts.get(article.id)?.fingerprint ?? [],
    postId: article.postId ?? null,
  });
  const fetched = new Set<string>();
  const look = async (article: LiveArticle, url: string, via: FoundVia): Promise<LiveVerdict["status"]> => {
    fetched.add(url);
    outcome.requests += 1;
    const verdict = await confirmLive(url, scope, factsFor(article), deps);
    if (verdict.status !== "live") return verdict.status;
    outcome.found.push({ articleId: article.id, url: verdict.url, via });
    remaining.delete(article.id);
    return "live";
  };
  const confirm = async (article: LiveArticle, url: string, via: FoundVia) => (await look(article, url, via)) === "live";

  // Candidates per article, best first, from the site's own post list and then its sitemaps (and discovery's sources).
  const candidates = new Map<string, { url: string; via: FoundVia; rank: number }[]>();
  const offer = (url: string, title: string | null, via: FoundVia, postId: string | null = null) => {
    if (!inScope(url, scope) || isPreviewUrl(url)) return;
    const segment = urlSlug(url);
    for (const article of remaining.values()) {
      const byPost = (postId !== null && article.postId === postId) || (via === "site_posts" && sameAddress(article.publishedUrl, url));
      const byTitle = title ? titleMatches(article.title, title) : false;
      const bySlug = slugMatches(segment, [article.slug, slugFromTitle(article.title)]);
      if (!byPost && !byTitle && !bySlug) continue;
      const list = candidates.get(article.id) ?? [];
      if (list.some((entry) => entry.url === url)) continue;
      list.push({ url, via, rank: byPost || byTitle || bySlug === "exact" ? 0 : 1 });
      candidates.set(article.id, list);
    }
  };
  const uncovered = () => [...remaining.keys()].some((id) => !(candidates.get(id) ?? []).some((entry) => entry.rank === 0));

  const daily = async () => {
    /*
      1. The address we already know. A WordPress draft's preview address is
      tried without its preview parameters. A delivered post whose address is
      gone may have been given another: WordPress is asked for it by its id.
      Those the site's own list of posts already shows go first. The address
      alone proves nothing: WordPress gives a draft one too.
    */
    const listed = await db
      .select({ url: sitePosts.url, title: sitePosts.title, remoteId: sitePosts.remoteId })
      .from(sitePosts)
      .where(eq(sitePosts.websiteId, site.websiteId));
    const known: { article: LiveArticle; url: string }[] = [];
    for (const article of remaining.values()) {
      if (!article.publishedUrl || !/^https?:\/\//i.test(article.publishedUrl)) continue;
      try {
        const url = cleanUrl(article.publishedUrl);
        if (inScope(url, scope) && !isHome(url)) known.push({ article, url });
      } catch {
        // Not an address.
      }
    }
    const inList = ({ article }: { article: LiveArticle }) =>
      listed.some((post) => article.postId === String(post.remoteId) || sameAddress(article.publishedUrl, post.url));
    const first = known.filter(inList);
    let asked = 0;
    for (const { article, url } of [...first, ...dailyShare(known.filter((entry) => !first.includes(entry)), limits.knownUrls, now)]) {
      if (asked >= limits.knownUrls) break;
      asked += 1;
      const answer = await look(article, url, "published_url");
      if (answer !== "missing" || !article.postId || askedPostId(url) !== null || asked >= limits.knownUrls) continue;
      asked += 1;
      await look(article, `${scope.origin}/?p=${article.postId}`, "published_url");
    }
    if (remaining.size === 0) return;

    // 2. site_posts: read daily from a WordPress site's public API, no request needed. A delivered post by its address or id, whatever its title is now.
    for (const post of listed) offer(post.url, post.title, "site_posts", String(post.remoteId));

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
    Discovery (live-discovery.ts): where a new post shows first. One budget
    for every request it makes, one at a time.
  */
  const discover = async () => {
    const budget = { ...LIVE_DISCOVERY_LIMITS, requests: discoveryRequests };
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
  if (discoveryRequests > 0 && remaining.size > 0) await discover();
  outcome.unreadable = asked && !answered;
  return outcome;
}

/* ------------------------------------------------------------------------ */
/* The daily run                                                            */
/* ------------------------------------------------------------------------ */

/** Delivered states an article can be live in without RepGet knowing. */
export const LIVE_CHECK_STATUSES = ["draft", "scheduled", "published"];

/** Not known to be live: never seen, or RepGet's own later delivery took it offline (and its owner may have put it back). */
const notKnownLiveSql = or(isNull(articles.firstLiveAt), takenOfflineSql);

/**
 * The WordPress post RepGet's latest delivery of an article made, as its id;
 * null for another platform. The plugin's deliveries have no integration row.
 * For a query with articles in scope.
 */
export const deliveredPostIdSql: SQL<string | null> = sql<string | null>`(
  select case when (delivery.integration_id is null or cms.kind = 'wordpress') and delivery.remote_id ~ '^[0-9]+$' then delivery.remote_id end
  from publish_logs delivery
  left join integrations cms on cms.id = delivery.integration_id
  where delivery.article_id = ${sql`${articles.id}`} and delivery.status = 'published' and delivery.remote_id is not null
  order by delivery.created_at desc
  limit 1
)`;

const DAY_MS = 24 * 3_600_000;

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * The websites with articles that may be live without RepGet knowing, newest
 * articles first: written or approved within LIVE_CHECK_DAYS, or delivered to
 * the website's CMS and no older than LIVE_CHECK_DELIVERED_DAYS. Over
 * LIMITS.sites, a random selection, websites with a recent article first:
 * each gets its turn over a few days.
 */
export async function pendingLiveChecks(now: Date = new Date(), limits = LIVE_CHECK_LIMITS): Promise<LiveSite[]> {
  const since = new Date(now.getTime() - LIVE_CHECK_DAYS * DAY_MS);
  const rows = await db
    .select({
      id: articles.id,
      websiteId: articles.websiteId,
      title: sql<string>`${customerTitleSql}`,
      slug: sql<string | null>`(case when ${heldFromCustomerSql} then ${articles.approvedRevision} ->> 'slug' else ${articles.slug} end)`,
      publishedUrl: articles.publishedUrl,
      createdAt: articles.createdAt,
      approvedAt: articles.reviewApprovedAt,
      postId: deliveredPostIdSql,
      url: websites.url,
      domain: websites.domain,
      sitemapUrl: websites.sitemapUrl,
    })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(
      and(
        notKnownLiveSql,
        inArray(articles.status, LIVE_CHECK_STATUSES),
        sql`${articles.bodyHtml} is not null`,
        or(
          gte(articles.createdAt, since),
          gte(articles.reviewApprovedAt, since),
          and(isNotNull(articles.publishedUrl), gte(articles.createdAt, new Date(now.getTime() - LIVE_CHECK_DELIVERED_DAYS * DAY_MS))),
        ),
        not(nothingToShowSql),
      ),
    )
    .orderBy(sql`${articles.createdAt} desc`)
    .limit(20_000);

  const sites = new Map<string, { site: LiveSite; newest: number }>();
  for (const row of rows) {
    const entry = sites.get(row.websiteId) ?? { site: { websiteId: row.websiteId, url: row.url, domain: row.domain, sitemapUrl: row.sitemapUrl, articles: [] }, newest: 0 };
    entry.site.articles.push({ id: row.id, title: row.title, slug: row.slug, publishedUrl: row.publishedUrl, createdAt: row.createdAt.toISOString(), postId: row.postId });
    // Since the customer could first do something with it: written, or approved by the team later.
    entry.newest = Math.max(entry.newest, row.createdAt.getTime(), row.approvedAt?.getTime() ?? 0);
    sites.set(row.websiteId, entry);
  }
  const all = [...sites.values()];
  const recent = (entry: { newest: number }) => entry.newest >= since.getTime();
  const chosen =
    all.length <= limits.sites
      ? all
      : [...shuffle(all.filter(recent)), ...shuffle(all.filter((entry) => !recent(entry)))].slice(0, limits.sites);
  // Only the day's articles: the list travels through the job's saved state.
  return chosen.map(({ site, newest }) => ({
    ...site,
    articles: dailyShare(site.articles, limits.articlesPerSite, now),
    discover: newest >= now.getTime() - LIVE_DISCOVER_DAYS * DAY_MS,
  }));
}

/**
 * Records an article as live at this address: published_url and
 * first_live_at, so the indexing job (queueNewlyLive) sends it. Only once:
 * an article already known to be live is left as it is. The article's status
 * is not changed - it is what the CMS stored for RepGet's own last delivery,
 * which the sending code goes by - and every count and badge reads the two
 * together (lib/articles/live-state.ts, liveOnSiteSql).
 *
 * `version`: the article's articleVersionSql as it was before the look at the
 * website began. A crawl takes minutes; an article changed since then (the
 * plugin said its post was taken back, a new delivery) is newer than what the
 * crawl saw, so it is left alone. The next check looks again.
 */
export async function markLive(
  found: { articleId: string; websiteId: string; url: string },
  now: Date = new Date(),
  version?: string,
): Promise<boolean> {
  const rows = await db
    .update(articles)
    .set({ publishedUrl: found.url, firstLiveAt: now })
    .where(and(eq(articles.id, found.articleId), eq(articles.websiteId, found.websiteId), notKnownLiveSql, version === undefined ? undefined : eq(articleVersionSql, version)))
    .returning({ id: articles.id });
  return rows.length > 0;
}

/**
 * When the article last changed, as the database's own text: compared for
 * "unchanged", never for "later", so no two clocks are compared.
 */
export const articleVersionSql: SQL<string> = sql<string>`${articles.updatedAt}::text`;

/** Checks a batch of websites side by side (different hosts), and records what was found. */
export async function checkSites(
  sites: LiveSite[],
  deps: LiveCheckDeps = {},
  now: Date = new Date(),
  options: CheckSiteOptions = {},
): Promise<{ sites: number; found: number; requests: number }> {
  // Read before the first request: what is recorded meanwhile is newer than what the crawl sees (markLive).
  const ids = sites.flatMap((site) => site.articles.map((article) => article.id));
  const versions = new Map(
    ids.length === 0 ? [] : (await db.select({ id: articles.id, version: articleVersionSql }).from(articles).where(inArray(articles.id, ids))).map((row) => [row.id, row.version]),
  );
  const outcomes = await Promise.all(
    sites.map((site) =>
      checkSite(site, deps, LIVE_CHECK_LIMITS, { now, ...options }).catch((error) => {
        console.error("[live-check] website check failed", site.websiteId, error);
        return { websiteId: site.websiteId, found: [], requests: 0, unreadable: true } as SiteOutcome;
      }),
    ),
  );
  let found = 0;
  let requests = 0;
  for (const outcome of outcomes) {
    requests += outcome.requests;
    if (outcome.unreadable) {
      await recordPipelineEvent({
        stage: "delivery",
        code: LIVE_LOOKUP_FAILED,
        level: "warning",
        websiteId: outcome.websiteId,
        detail: { requests: outcome.requests },
        dedupeKey: `${now.toISOString().slice(0, 10)}:delivery:${LIVE_LOOKUP_FAILED}:${outcome.websiteId}`,
      });
    }
    for (const hit of outcome.found) {
      if (await markLive({ articleId: hit.articleId, websiteId: outcome.websiteId, url: hit.url }, now, versions.get(hit.articleId))) found += 1;
    }
  }
  return { sites: sites.length, found, requests };
}
