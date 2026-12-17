import "server-only";

import { checkedPicture, type CheckedPicture } from "@/lib/brand/page-images";
import { firstPicture, type LookReaders, type SitePageHtml } from "@/lib/brand/read-site-look";
import { pageName, relatedLinks, type LookLink, type LookPicture, type SiteLook } from "@/lib/brand/site-look";
import { articleLanguage } from "@/lib/websites/article-locales";

import { BANNER_LIMITS, NO_EXTRAS, type BannerExtras, type BannerPicture } from "./banner-html";

/**
 * What a footer banner shows besides its words (banner-html.ts), for ONE
 * article, from the business's own site: the page closest to the article's
 * subject, as the second button, and that page's own picture. Nothing close
 * enough: the page and the picture found when the site was read
 * (lib/brand/read-site-look.ts). Every page is opened and every picture
 * downloaded and decoded before it is used; anything that fails is left out.
 *
 * The words are the site's own (a menu entry, a page's heading), used only
 * when they promise nothing (`accepts`) and the page is in the article's
 * language. At most PAGES pages are opened.
 */

const PAGES = 3;

export type BannerExtrasInput = {
  look: SiteLook | null;
  /** The article's title and keyword. */
  about: string;
  brandName: string;
  language: string | null;
  /** The page the main button opens. */
  buttonUrl: string;
  homeUrl: string;
  /** The offer's own page (guarded articles): its picture comes first. */
  offerUrl?: string | null;
  /** Whether words of the site may stand in the banner. */
  accepts: (text: string) => boolean;
};

export type BannerExtrasDeps = Pick<LookReaders, "page" | "image"> & {
  /** Stores the fitted picture; without it the picture's own address is used. */
  store?: (data: Buffer, contentType: string, name: string) => Promise<string>;
};

/** One page is one address, however it is written. */
const pageKey = (url: string) => {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return url;
  }
};

export async function bannerExtras(input: BannerExtrasInput, deps: BannerExtrasDeps): Promise<BannerExtras> {
  const { look } = input;
  const languages = [articleLanguage(look?.language), articleLanguage(input.language)];
  // A page in another language than the article: its picture, not its words.
  const sameLanguage = languages[0] === null || languages[1] === null || languages[0] === languages[1];
  const words = (text: string | null | undefined, max: number): string | null => {
    const clean = text?.replace(/\s+/g, " ").trim() ?? "";
    return sameLanguage && clean && clean.length <= max && input.accepts(clean) ? clean : null;
  };
  const taken = new Set([pageKey(input.buttonUrl), pageKey(input.homeUrl)]);

  const close = look ? relatedLinks(look.links, input.about, input.brandName) : [];
  const candidates: LookLink[] = [...(input.offerUrl ? [{ url: input.offerUrl, text: "" }] : []), ...close];
  let second: BannerExtras["second"] = null;
  let found: { picture: LookPicture; checked: CheckedPicture; caption: string | null } | null = null;

  const opened = new Set<string>();
  for (const link of candidates) {
    if (opened.size >= PAGES || (second && found)) break;
    const key = pageKey(link.url);
    const text = words(link.text, BANNER_LIMITS.button);
    const forButton = !second && text !== null && !taken.has(key);
    if (opened.has(key) || (!forButton && found)) continue;
    opened.add(key);
    const page: SitePageHtml | null = await deps.page(link.url).catch(() => null);
    // Not there, or sent back to the homepage.
    if (!page || new URL(page.url).pathname === "/") continue;
    if (forButton) second = { text, url: link.url };
    if (!found) {
      const picture = await firstPicture(page, deps).catch(() => null);
      if (picture) found = { ...picture, caption: words(pageName(page.html), BANNER_LIMITS.caption) ?? words(link.text, BANNER_LIMITS.caption) };
    }
  }

  if (!second && look?.page && !taken.has(pageKey(look.page.url))) {
    const text = words(look.page.text, BANNER_LIMITS.button);
    if (text && (await deps.page(look.page.url).catch(() => null))) second = { text, url: look.page.url };
  }
  if (!found && look?.picture) {
    const data = await deps.image(look.picture.url).catch(() => null);
    const checked = data ? await checkedPicture(data) : null;
    const from = look.links.find((link) => pageKey(link.url) === pageKey(look.picture!.pageUrl));
    if (checked) found = { picture: look.picture, checked, caption: words(from?.text, BANNER_LIMITS.caption) };
  }

  const phone = look?.phone ?? null;
  if (!found) return { ...NO_EXTRAS, second, phone };
  const alt = words(found.picture.alt, 120) ?? found.caption ?? input.brandName;
  let url: string | null = found.picture.url;
  if (deps.store) url = await deps.store(found.checked.jpeg, "image/jpeg", alt).catch(() => null);
  const picture: BannerPicture | null = url ? { url, width: found.checked.width, height: found.checked.height, alt, caption: found.caption, pageUrl: found.picture.pageUrl } : null;
  return { second, picture, phone };
}
