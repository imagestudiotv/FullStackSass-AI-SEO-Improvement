import * as cheerio from "cheerio";

import { CRAWLER_USER_AGENT, CrawlError, fetchHomepage, isTransient, snapshotProblem, type PageSnapshot } from "@/lib/websites/crawl";
import { fetchPage } from "@/lib/websites/fetch-page";

/**
 * A site whose homepage refuses RepGet (strict bot protection: a 403, a 451
 * or a Cloudflare challenge) read through the public, machine-readable
 * addresses the site itself publishes for programs:
 *
 *  1. WordPress's REST API: /wp-json/ (the site's name and tagline) and
 *     /wp-json/wp/v2/pages and /posts (published pages and posts, the same
 *     text anyone sees);
 *  2. its RSS or Atom feed (/feed/, /rss.xml, /feed.xml, /atom.xml).
 *
 * HONEST, NOT EVASIVE: each request goes out as RepGet's identified crawler
 * (and fetchPage's one retry with a normal browser's header set, as for any
 * page); no CAPTCHA or challenge is solved, no cookie replayed, nothing
 * rotated. Where these addresses are blocked too, the site stays unread and
 * the content plan uses the domain and Search Console fallback
 * (lib/keywords/fallback-profile.ts, PR #175). Same origin only, every
 * redirect hop re-checked, small byte and time caps.
 *
 * The snapshot says where it came from (readFrom), so nothing downstream
 * mistakes it for the page itself (an audit never uses this path).
 */

export type PublicFetch = (url: string) => Promise<{ status: number; contentType: string; body: string } | null>;

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 1_000_000;
const MAX_TEXT_CHARS = 12_000;
const MAX_HOPS = 3;

/** One public address, as text; null when it cannot be read. */
function defaultFetch(isAllowedHost: (url: string) => boolean): PublicFetch {
  return async (start) => {
    let url = start;
    for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const response = await fetchPage(
          url,
          { "user-agent": CRAWLER_USER_AGENT, accept: "application/json, application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.5", "accept-language": "*" },
          TIMEOUT_MS,
          controller.signal,
          {},
          { maxBytes: MAX_BYTES, overflow: "truncate" },
        );
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          const next = location ? new URL(location, url).toString() : null;
          if (!next || new URL(next).origin !== new URL(start).origin || !isAllowedHost(next)) return null;
          url = next;
          continue;
        }
        return { status: response.status, contentType: response.headers.get("content-type") ?? "", body: await response.text() };
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  };
}

const plain = (html: unknown): string =>
  typeof html === "string" ? cheerio.load(`<div>${html}</div>`)("div").text().replace(/\s+/g, " ").trim() : "";

/** A challenge page or a refusal dressed as content: not the site's own words. */
function looksLikeChallenge(body: string): boolean {
  return /cf-chl-|challenge-platform|Just a moment\.\.\.|Attention Required! \| Cloudflare|captcha/i.test(body.slice(0, 20_000));
}

type Item = { title: string; text: string; url: string | null };

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

async function readWordPress(origin: string, get: PublicFetch): Promise<{ name: string | null; description: string | null; items: Item[] } | null> {
  const root = await get(`${origin}/wp-json/`);
  if (!root || root.status !== 200 || !/json/i.test(root.contentType) || looksLikeChallenge(root.body)) return null;
  const info = parseJson(root.body) as { name?: unknown; description?: unknown; namespaces?: unknown } | null;
  if (!info || typeof info !== "object" || !Array.isArray(info.namespaces)) return null;
  const items: Item[] = [];
  for (const kind of ["pages", "posts"]) {
    const list = await get(`${origin}/wp-json/wp/v2/${kind}?per_page=10&_fields=link,title,excerpt,content`);
    if (!list || list.status !== 200 || !/json/i.test(list.contentType)) continue;
    const rows = parseJson(list.body);
    if (!Array.isArray(rows)) continue;
    for (const row of rows as { link?: unknown; title?: { rendered?: unknown }; excerpt?: { rendered?: unknown }; content?: { rendered?: unknown } }[]) {
      const title = plain(row?.title?.rendered);
      const text = plain(row?.content?.rendered) || plain(row?.excerpt?.rendered);
      if (title || text) items.push({ title, text, url: typeof row?.link === "string" ? row.link : null });
    }
  }
  return { name: plain(info.name) || null, description: plain(info.description) || null, items };
}

async function readFeed(origin: string, get: PublicFetch): Promise<{ name: string | null; description: string | null; lang: string | null; items: Item[] } | null> {
  for (const path of ["/feed/", "/rss.xml", "/feed.xml", "/atom.xml"]) {
    const feed = await get(`${origin}${path}`);
    if (!feed || feed.status !== 200 || !/xml|rss|atom/i.test(feed.contentType) || looksLikeChallenge(feed.body)) continue;
    const $ = cheerio.load(feed.body, { xml: true });
    const channel = $("channel").first().length ? $("channel").first() : $("feed").first();
    if (!channel.length) continue;
    const items: Item[] = [];
    channel.find("item, entry").slice(0, 20).each((_, element) => {
      const entry = $(element);
      const link = entry.find("link").first();
      const title = plain(entry.find("title").first().text());
      const text = plain(entry.find("description, summary, content").first().text());
      if (title || text) items.push({ title, text, url: link.attr("href") ?? (link.text().trim() || null) });
    });
    return {
      name: plain(channel.children("title").first().text()) || null,
      description: plain(channel.children("description, subtitle").first().text()) || null,
      lang: channel.children("language").first().text().trim().slice(0, 10) || $("feed").attr("xml:lang") || null,
      items,
    };
  }
  return null;
}

/**
 * The site read from its public API or feed, as a homepage snapshot; null
 * when neither is there or neither says anything.
 */
export async function readFromPublicEndpoints(
  siteUrl: string,
  isAllowedHost: (url: string) => boolean,
  deps: { fetch?: PublicFetch } = {},
): Promise<PageSnapshot | null> {
  let origin: string;
  try {
    origin = new URL(siteUrl).origin;
  } catch {
    return null;
  }
  if (!isAllowedHost(origin)) return null;
  const get = deps.fetch ?? defaultFetch(isAllowedHost);

  const wordpress = await readWordPress(origin, get);
  // The feed only when WordPress gave no pages or posts (or is not there).
  const feed = wordpress && wordpress.items.length > 0 ? null : await readFeed(origin, get);
  if (!wordpress && !feed) return null;
  const items = wordpress && wordpress.items.length > 0 ? wordpress.items : (feed?.items ?? []);
  const name = wordpress?.name ?? feed?.name ?? null;
  const description = wordpress?.description ?? feed?.description ?? null;
  if (!name && !description && items.length === 0) return null;
  const source = { items, lang: feed?.lang ?? null };

  const sameSite = (url: string | null): URL | null => {
    if (!url) return null;
    try {
      const parsed = new URL(url, origin);
      return parsed.origin === origin ? parsed : null;
    } catch {
      return null;
    }
  };
  const urls = source.items.map((item) => sameSite(item.url)).filter((url): url is URL => url !== null);
  const text = [name, description, ...source.items.map((item) => [item.title, item.text].filter(Boolean).join(". "))]
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_TEXT_CHARS);

  return {
    finalUrl: `${origin}/`,
    statusCode: 200,
    title: name,
    metaDescription: description,
    ogSiteName: name,
    lang: source.lang,
    h1: name,
    headings: source.items.map((item) => item.title).filter(Boolean).slice(0, 40),
    text,
    internalLinks: [...new Set(urls.map((url) => url.pathname))].slice(0, 100),
    externalHosts: [],
    wordCount: text ? text.split(/\s+/).length : 0,
    internalUrls: [...new Set(urls.map((url) => `${url.origin}${url.pathname}`))].slice(0, 200),
    images: [],
    canonical: null,
    h1Count: 0,
    noindex: false,
    htmlBytes: 0,
    faviconUrl: null,
    ogImageUrl: null,
    platformSignals: wordpress ? [`${origin}/wp-json/`, "WordPress"] : [],
    generator: null,
    readFrom: wordpress && (wordpress.items.length > 0 || !feed?.items.length) ? "wordpress-api" : "feed",
  };
}

/** The homepage refused us: a security setting, not an outage (crawl.ts). */
export function isRefusal(error: unknown): error is CrawlError {
  return error instanceof CrawlError && (error.status === 403 || error.status === 451);
}

/**
 * The homepage, or - when the site refuses automated visitors - the same
 * site read from its public API or feed. Any other failure, or a refusal
 * with nothing public to read, is thrown as the homepage's own error.
 *
 * `wide` (the safer article writer, lib/articles/article-guard.ts): the
 * public addresses are also asked when the homepage's server answers with an
 * error, and when the homepage gives no text because scripts write it or it
 * says almost nothing. Never past a password, and never when the site does
 * not answer at all: its other addresses would not either.
 */
export async function fetchHomepageOrPublic(
  url: string,
  isAllowedHost: (candidate: string) => boolean,
  deps: { fetchHomepage?: typeof fetchHomepage; fetch?: PublicFetch; wide?: boolean } = {},
): Promise<PageSnapshot> {
  const published = async () => {
    const snapshot = await readFromPublicEndpoints(url, isAllowedHost, { fetch: deps.fetch }).catch(() => null);
    return snapshot && snapshot.wordCount >= 20 ? snapshot : null;
  };
  let page: PageSnapshot;
  try {
    page = await (deps.fetchHomepage ?? fetchHomepage)(url, isAllowedHost);
  } catch (error) {
    const serverError = deps.wide === true && error instanceof CrawlError && error.status !== undefined && isTransient(error);
    if (!isRefusal(error) && !serverError) throw error;
    const snapshot = await published();
    if (!snapshot) throw error;
    return snapshot;
  }
  if (!deps.wide || !snapshotProblem(page)) return page;
  const snapshot = await published();
  if (!snapshot || snapshot.wordCount <= page.wordCount) return page;
  // What the homepage did give is kept: its links, language, icon and picture.
  return {
    ...snapshot,
    lang: snapshot.lang ?? page.lang,
    internalUrls: [...new Set([...page.internalUrls, ...snapshot.internalUrls])].slice(0, 200),
    faviconUrl: page.faviconUrl,
    ogImageUrl: page.ogImageUrl,
    platformSignals: [...page.platformSignals, ...snapshot.platformSignals],
  };
}
