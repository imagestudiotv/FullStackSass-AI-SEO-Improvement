import "server-only";

import { safeFetch } from "@/lib/net/safe-fetch";
import { CRAWLER_USER_AGENT } from "@/lib/websites/crawl";

import { pageKey, readPage, sameSite } from "./page";
import type { PageFacts } from "./types";

/** The most main pages read per website. */
export const DEEP_PAGES = 60;
/** The whole reading's time limit. What was read by then is used. */
export const DEEP_READ_MS = 60_000;
const AT_ONCE = 3;
/** The most pages read of one folder: products, profiles and the like are made from one template, and would leave no room for the rest. */
export const FOLDER_PAGES = 15;

/** Never a main page: blog posts, files, shop and account screens, feeds, archives. */
const SKIP =
  /\/(blog|posts?|editorial|news|articles?|articoli|notizie|noticias|actualites|aktuelles|stiri|magazine|journal|insights|tag|tags|category|categoria|categorie|author|autore|feed|wp-admin|wp-json|wp-login\.php|cart|checkout|basket|carrello|carrito|pagamento|finalizar-compra|my-account|account|login|signin|sign-in|logout)(\/|$)|\/\d{4}\/\d{2}\/|\/page\/\d+|\.(jpe?g|png|gif|svg|webp|avif|pdf|zip|mp4|mp3|css|js|ico|xml|txt|json|woff2?)$/i;

export function isMainPage(url: string): boolean {
  try {
    return !SKIP.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** The folder a page is in ("/products"), profiles ("/@name") as one; null for a page at the top. The language prefix does not count. */
export function folderOf(url: string): string | null {
  const parts = new URL(url).pathname.split("/").filter(Boolean);
  if (/^[a-z]{2}(-[a-z]{2})?$/i.test(parts[0] ?? "") && parts.length > 1) parts.shift();
  if (parts[0]?.startsWith("@")) return "/@";
  return parts.length > 1 ? `/${parts.slice(0, -1).join("/")}` : null;
}

export type FetchPage = (url: string) => Promise<{ url: string; status: number; html: string } | null>;

const fetchHtml: FetchPage = async (url) => {
  try {
    const response = await safeFetch(url, { headers: { "user-agent": CRAWLER_USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", "accept-encoding": "gzip, br" }, timeoutMs: 20_000, maxBytes: 2_500_000, overflow: "truncate" });
    const type = response.headers.get("content-type") ?? "";
    return { url: response.url || url, status: response.status, html: response.ok && /html/i.test(type) ? await response.text() : "" };
  } catch {
    return null;
  }
};

/**
 * The website's main pages: the homepage (already fetched), then the pages it
 * links to, then the sitemap's, then what those link to. Pages in the
 * homepage's language first, so a site in three languages is not cut off in
 * the middle of one, and at most FOLDER_PAGES per folder. `complete`: nothing
 * else was left unread.
 */
export async function readMainPages(
  input: { homepageUrl: string; homepageHtml: string | null; sitemapPages: string[] },
  options: { limit?: number; ms?: number; fetchPage?: FetchPage } = {},
): Promise<{ pages: PageFacts[]; complete: boolean }> {
  const limit = options.limit ?? DEEP_PAGES;
  const stopAt = Date.now() + (options.ms ?? DEEP_READ_MS);
  const fetchPage = options.fetchPage ?? fetchHtml;
  if (!input.homepageHtml) return { pages: [], complete: false };

  const home = readPage(input.homepageHtml, input.homepageUrl);
  const pages: PageFacts[] = [home];
  const seen = new Set([home.key]);
  const queue: string[] = [];
  const folders = new Map<string, number>();
  const otherLanguage = (url: string) => {
    const first = new URL(url).pathname.split("/")[1] ?? "";
    return /^[a-z]{2}(-[a-z]{2})?$/i.test(first) && first.slice(0, 2).toLowerCase() !== home.lang;
  };
  const add = (urls: string[]) => {
    for (const url of urls) {
      if (!sameSite(url, input.homepageUrl) || !isMainPage(url)) continue;
      const key = pageKey(url);
      if (seen.has(key)) continue;
      seen.add(key);
      const folder = folderOf(url);
      if (folder !== null) {
        const taken = folders.get(folder) ?? 0;
        if (taken >= FOLDER_PAGES) continue;
        folders.set(folder, taken + 1);
      }
      queue.push(url);
    }
  };
  add(home.links.filter((link) => link.internal).map((link) => link.url));
  add(input.sitemapPages);
  // The homepage's language first, also among pages found later.
  const next = () => {
    const own = queue.findIndex((url) => !otherLanguage(url));
    return queue.splice(Math.max(own, 0), 1)[0];
  };

  let busy = 0;
  let unread = 0;
  const worker = async () => {
    while (pages.length + busy < limit && Date.now() < stopAt) {
      const url: string | undefined = next();
      if (!url) {
        if (busy === 0) return;
        await new Promise((resolve) => setTimeout(resolve, 50));
        continue;
      }
      busy += 1;
      const answer = await fetchPage(url).catch(() => null);
      busy -= 1;
      // An error page is the link check's business, not a main page.
      if (!answer || !answer.html) {
        if (!answer || answer.status === 403 || answer.status === 429) unread += 1;
        continue;
      }
      const page = readPage(answer.html, answer.url);
      if (pages.some((known) => known.key === page.key) || !sameSite(answer.url, input.homepageUrl)) continue;
      pages.push(page);
      add(page.links.filter((link) => link.internal).map((link) => link.url));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return { pages, complete: queue.length === 0 && unread === 0 };
}
