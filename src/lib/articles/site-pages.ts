import { eq } from "drizzle-orm";

import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { navigationCandidates, pageTitle, sitemapCandidates } from "@/lib/articles/link-inventory";
import { cachedPages, verifyUrls, type VerifyOptions } from "@/lib/articles/link-verify";
import { keyWords, overlap, pathWords } from "@/lib/articles/link-words";
import { excludedPage, kindRank, usefulPageKind } from "@/lib/articles/useful-pages";
import { isUsefulPath } from "@/lib/backlinks/sitemap";
import { db } from "@/lib/db";
import { pages } from "@/lib/db/schema";

/**
 * A website's pages, discovered and verified BEFORE its first article.
 *
 * On 2026-12-02 a new customer's first article went out with no link to
 * their site: the article was written three minutes after sign-up, nothing
 * had read the site's pages yet, and the linker found nothing it could
 * verify in time. Now the website analysis (analyze-website.ts) reads the
 * site's page list and verifies the pages worth linking, into the same cache
 * the linker reads (link-verify.ts provider_cache, "internal-link"); the
 * article writer is handed those pages (pagesForWriter), and the linker
 * finds them verified (link-inventory.ts).
 *
 * BOUNDED AND HARMLESS. The home page is checked first, and a site that
 * gives no response at all is left there. The sitemap: the configured one, robots.txt's
 * Sitemap: lines, then /wp-sitemap.xml, /sitemap_index.xml and /sitemap.xml
 * - at most 8 files (link-inventory.ts), none started after
 * SITEMAP_TIME_MS. The home page's own links come from the analysis's
 * homepage read, which already went through the bot-protected public-read
 * path when the site refuses us (lib/websites/public-read.ts): no request.
 * Then at most MAX_VERIFY pages are checked, 4 at a time, within
 * VERIFY_TIME_MS, every request through the SSRF-safe fetch
 * (link-verify.ts fetchWithinScope: same site only, each redirect hop
 * checked). Nothing here throws: a failure leaves the cache as it was.
 */

/** No sitemap request is started after this long. */
const SITEMAP_TIME_MS = 12_000;
/** Wall-clock budget for checking the pages. */
const VERIFY_TIME_MS = 20_000;
/** Pages checked per discovery, the home page included. */
const MAX_VERIFY = 15;
/** A sitemap with fewer entries than this is "tiny": the home page's links are read too. */
const TINY_SITEMAP = 20;
/** Pages handed to the writer. */
const MAX_WRITER_PAGES = 8;

export type SiteForPages = { id: string; url: string; domain: string | null; sitemapUrl: string | null };

/** The website's home page: its address without query or fragment. */
export function homeUrl(siteUrl: string): string | null {
  try {
    const url = new URL(siteUrl);
    return `${url.origin}${url.pathname || "/"}`;
  } catch {
    return null;
  }
}

const isHome = (url: string, scope: SiteScope) => {
  try {
    const parsed = new URL(url);
    return inScope(parsed, scope) && parsed.pathname.replace(/\/+$/, "") === "";
  } catch {
    return false;
  }
};

const pathDepth = (url: string) => {
  try {
    return new URL(url).pathname.split("/").filter(Boolean).length;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
};

/**
 * The pages to check, best first: the home page, then the pages useful in
 * any article (pricing, demo, example, case study, product, service,
 * contact), then the rest by how near the top of the site they are. Never
 * legal, account, cart or application pages.
 */
export function pagesToCheck(site: { url: string }, scope: SiteScope, urls: string[], max = MAX_VERIFY): string[] {
  const home = homeUrl(site.url);
  const candidates = [...new Set(urls)].filter((url) => {
    if (!inScope(url, scope) || excludedPage(url)) return false;
    try {
      return isUsefulPath(new URL(url).pathname);
    } catch {
      return false;
    }
  });
  const rank = (url: string) => {
    const kind = usefulPageKind(url);
    return kind ? kindRank(kind) : 100 + pathDepth(url);
  };
  const ordered = candidates.sort((a, b) => rank(a) - rank(b) || a.length - b.length);
  return [...(home ? [home] : []), ...ordered].slice(0, max);
}

export type DiscoveryResult = { listed: number; navigation: number; checked: number; verified: number };

/**
 * Discovers the site's pages and verifies the best of them into the cache.
 * `navigation`: the home page's links as the analysis just read them
 * (PageSnapshot.internalUrls); without it, the ones it recorded (pages).
 * Never throws.
 */
export async function discoverSitePages(
  site: SiteForPages,
  options: VerifyOptions & { navigation?: string[] } = {},
): Promise<DiscoveryResult> {
  const result: DiscoveryResult = { listed: 0, navigation: 0, checked: 0, verified: 0 };
  try {
    const scope = siteScope({ url: site.url, domain: site.domain });
    /*
      The home page first: a site that does not answer at all (no response:
      DNS, timeout) is not asked for its sitemap files one by one as well.
      An answer of any kind - even a refusal - goes on to the sitemap.
    */
    const home = homeUrl(site.url);
    if (home) {
      const first = (await verifyUrls(site.id, [home], scope, { ...options, budgetMs: VERIFY_TIME_MS })).get(home);
      result.checked = 1;
      if (first?.status === "ok") result.verified = 1;
      if (first?.status === "unavailable" && first.httpStatus === null) return result;
    }
    const listed = await sitemapCandidates(scope, site.sitemapUrl, { ...options, stopAt: Date.now() + SITEMAP_TIME_MS }).catch(() => []);
    result.listed = listed.length;

    let navigation: string[] = [];
    if (listed.length < TINY_SITEMAP) {
      const links =
        options.navigation ??
        navigationCandidates(
          await db.select({ url: pages.url, internalLinks: pages.internalLinks }).from(pages).where(eq(pages.websiteId, site.id)),
          scope,
        );
      navigation = links.filter((url) => inScope(url, scope));
      result.navigation = navigation.length;
    }

    // The home page is in the list again, answered from the cache.
    const urls = pagesToCheck(site, scope, [...listed, ...navigation]);
    result.checked = urls.length;
    if (urls.length === 0) return result;
    const verdicts = await verifyUrls(site.id, urls, scope, { ...options, budgetMs: VERIFY_TIME_MS, concurrency: 4 });
    result.verified = [...verdicts.values()].filter((verdict) => verdict.status === "ok").length;
    return result;
  } catch {
    return result;
  }
}

export type WriterPage = { url: string; title: string; description: string | null };

/**
 * The verified pages the writer may link to, from the cache (no request):
 * first those about the article's subject, then those useful in any article.
 * Never the home page (linked on the business's name, in code), the article
 * itself, or a legal, account, cart or application page. When the cache has
 * no verified page of this website at all - a website analysed before this
 * was built - the pages are discovered first (`discover`), within the same
 * bounds.
 */
export async function pagesForWriter(
  site: SiteForPages,
  input: { subject: string; excludeUrls?: string[]; discover?: boolean },
  options: VerifyOptions = {},
): Promise<WriterPage[]> {
  const scope = siteScope({ url: site.url, domain: site.domain });
  const now = (options.now ?? (() => new Date()))();
  const pick = (cached: Awaited<ReturnType<typeof cachedPages>>) => {
    const excluded = new Set(input.excludeUrls ?? []);
    const seen = new Set<string>();
    const subject = keyWords(input.subject);
    const out: { page: WriterPage; rank: number }[] = [];
    for (const verdict of cached) {
      if (!verdict.isHtml) continue;
      const url = verdict.finalUrl ?? verdict.url;
      if (seen.has(url) || excluded.has(url) || !inScope(url, scope) || isHome(url, scope)) continue;
      seen.add(url);
      try {
        if (!isUsefulPath(new URL(url).pathname)) continue;
      } catch {
        continue;
      }
      if (excludedPage(url, verdict.title)) continue;
      const title = pageTitle(verdict.title) ?? pathWords(url);
      const score = overlap(subject, new Set([...keyWords(title), ...keyWords(pathWords(url))]));
      const kind = usefulPageKind(url, verdict.title);
      if (score < 2 && !kind) continue;
      out.push({ page: { url, title, description: verdict.description ?? null }, rank: score >= 2 ? -score : kindRank(kind!) });
    }
    return out.sort((a, b) => a.rank - b.rank || a.page.url.length - b.page.url.length || a.page.url.localeCompare(b.page.url)).slice(0, MAX_WRITER_PAGES).map((entry) => entry.page);
  };

  let cached = await cachedPages(site.id, now);
  if (cached.length === 0 && input.discover) {
    await discoverSitePages(site, options);
    cached = await cachedPages(site.id, now);
  }
  return pick(cached);
}
