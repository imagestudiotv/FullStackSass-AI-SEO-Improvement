import "server-only";

import sharp from "sharp";

import { safeFetch } from "@/lib/net/safe-fetch";
import { roleOf, sameSite } from "@/lib/quality/site-reader";
import { CRAWLER_USER_AGENT } from "@/lib/websites/crawl";
import { fetchPage } from "@/lib/websites/fetch-page";

import { checkedPicture, readLogoPixels, type CheckedPicture } from "./page-images";
import { logoAddresses, pageName, pagePictures, sharedPicture, siteColours, siteLinks, sitePhone, stylesheetAddresses, type LookLink, type LookPicture, type SiteLook } from "./site-look";

/**
 * Reads a website's look (site-look.ts): its homepage, up to six of its
 * stylesheets, its logo, and up to three of its product, service or contact
 * pages for a picture and a second page to link to. Plain requests, no model
 * call. Every request goes through the SSRF-safe helpers (lib/net/safe-fetch
 * .ts, lib/websites/fetch-page.ts), with a size and a time limit each and one
 * deadline for all of them.
 */

export type SitePageHtml = { html: string; url: string };

export type LookReaders = {
  /** A page of the site, after its redirects; null when it cannot be read or leaves the site. */
  page: (url: string) => Promise<SitePageHtml | null>;
  stylesheet: (url: string) => Promise<string | null>;
  image: (url: string) => Promise<Buffer | null>;
};

const PAGE = { timeoutMs: 12_000, maxBytes: 2_500_000, hops: 4 };
const SHEET = { timeoutMs: 10_000, maxBytes: 1_500_000 };
const IMAGE = { timeoutMs: 12_000, maxBytes: 6 * 1024 * 1024 };
const PAGES_TRIED = 3;

/** The real readers, all of them ending at `signal`. */
export function lookReaders(signal: AbortSignal): LookReaders {
  const headers = { "user-agent": CRAWLER_USER_AGENT };
  return {
    page: async (url) => {
      let at = url;
      try {
        for (let hop = 0; hop <= PAGE.hops; hop++) {
          const response = await fetchPage(at, { ...headers, accept: "text/html,application/xhtml+xml", "accept-language": "*" }, PAGE.timeoutMs, signal, {}, { maxBytes: PAGE.maxBytes, overflow: "truncate" });
          const location = response.status >= 300 && response.status < 400 ? response.headers.get("location") : null;
          if (location) {
            at = new URL(location, at).toString();
            if (!sameSite(at, url)) return null;
            continue;
          }
          if (!response.ok || !/html/i.test(response.headers.get("content-type") ?? "")) return null;
          return { html: await response.text(), url: at };
        }
      } catch {
        // Not readable now.
      }
      return null;
    },
    stylesheet: async (url) => {
      try {
        const response = await safeFetch(url, { ...SHEET, overflow: "truncate", signal, headers: { ...headers, accept: "text/css,*/*;q=0.1" } });
        return response.ok && !/html/i.test(response.headers.get("content-type") ?? "") ? await response.text() : null;
      } catch {
        return null;
      }
    },
    image: async (url) => {
      try {
        const response = await safeFetch(url, { ...IMAGE, signal, headers: { ...headers, accept: "image/*" } });
        if (!response.ok || !/^image\//i.test(response.headers.get("content-type") ?? "")) return null;
        return Buffer.from(await response.arrayBuffer());
      } catch {
        return null;
      }
    },
  };
}

/** The first picture of a page that loads, is large enough and is no logo or icon. */
export async function firstPicture(page: SitePageHtml, readers: Pick<LookReaders, "image">, skip: ReadonlySet<string> = new Set()): Promise<{ picture: LookPicture; checked: CheckedPicture } | null> {
  for (const { url, alt } of pagePictures(page.html, page.url, skip).slice(0, 3)) {
    const data = await readers.image(url);
    const checked = data ? await checkedPicture(data) : null;
    if (checked) return { picture: { url, width: checked.width, height: checked.height, alt: alt || pageName(page.html) || "", pageUrl: page.url }, checked };
  }
  return null;
}

/** The pages most likely to show what the business sells, then its contact page. */
function pagesToOpen(links: readonly LookLink[], language: string | null): LookLink[] {
  const order = ["product", "services", "pricing", "work", null, "contact", "about"];
  const rank = (link: LookLink) => order.indexOf(roleOf(link.url, language));
  return links.filter((link) => rank(link) !== -1).sort((a, b) => rank(a) - rank(b));
}

/**
 * The look of the website at `url`; null when its homepage cannot be read.
 * `logoUrl`: the logo RepGet already has for it (the customer's upload...),
 * checked here for its colours before the one on its page.
 */
export async function siteLookOf(site: { url: string; logoUrl?: string | null }, readers: LookReaders): Promise<SiteLook | null> {
  // Everything starts here: a homepage that did not answer once is asked again, within the same deadline.
  const home = (await readers.page(site.url)) ?? (await readers.page(site.url));
  if (!home) return null;
  const language = /<html[^>]*\slang=["']?([a-z]{2,3}(?:[-_][a-z0-9]{2,8})?)/i.exec(home.html)?.[1] ?? null;

  const [sheets, logo] = await Promise.all([
    Promise.all(stylesheetAddresses(home.html, home.url).map((address) => readers.stylesheet(address))),
    (async () => {
      for (const address of new Set([site.logoUrl, ...logoAddresses(home.html, home.url)])) {
        if (!address || !/^https:\/\//i.test(address)) continue;
        const data = await readers.image(address);
        const pixels = data ? await readLogoPixels(data) : null;
        const meta = pixels && data ? await sharp(data).metadata().catch(() => null) : null;
        if (pixels && !pixels.photo && meta?.width && meta.height && meta.width >= 16 && meta.height >= 16) return { pixels, logo: { url: address, width: meta.width, height: meta.height, tone: pixels.tone } };
      }
      return null;
    })(),
  ]);

  const links = siteLinks(home.html, home.url, language);
  const look: SiteLook = {
    version: 1,
    host: new URL(site.url).hostname.toLowerCase().replace(/^www\./, ""),
    ...siteColours(home.html, sheets.filter((sheet): sheet is string => sheet !== null), logo?.pixels ?? null),
    logo: logo?.logo ?? null,
    phone: sitePhone(home.html),
    language,
    links,
    picture: null,
    page: null,
  };

  const skip = new Set([sharedPicture(home.html, home.url)].filter((url): url is string => url !== null));
  for (const link of pagesToOpen(links, language).slice(0, PAGES_TRIED)) {
    const page = await readers.page(link.url);
    // Sent back to the homepage: not a page of its own.
    if (!page || new URL(page.url).pathname === "/") continue;
    look.page ??= link;
    look.phone ??= sitePhone(page.html);
    look.picture ??= roleOf(link.url, language) === "contact" ? null : ((await firstPicture(page, readers, skip))?.picture ?? null);
    if (look.picture && look.phone) break;
  }
  return look;
}
