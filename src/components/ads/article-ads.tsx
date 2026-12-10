import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";

import { adsenseConfig } from "@/lib/ads/adsense-config";
import { BLOG_CHROME } from "@/lib/blog/locale";
import { CONSENT_COOKIE, parseConsent } from "@/lib/consent";
import { COUNTRY_HEADER, requestConsent } from "@/lib/consent-region";
import type { Locale } from "@/lib/i18n/config";

import { AdsenseLoader, AdsenseSlot } from "./adsense-slot";

export type ArticleAds = { top: ReactNode; end: ReactNode };

/**
 * The visitor's answer from the banner's cookie, else - with the region rule
 * on - the default for their country (lib/consent-region.ts): granted
 * outside the countries asked, as the browser will find too.
 */
async function requestConsented(): Promise<boolean> {
  const store = await cookies();
  const cookie = store.get(CONSENT_COOKIE)?.value;
  const answer = cookie ? parseConsent(`${CONSENT_COOKIE}=${cookie}`) : null;
  const country = (await headers()).get(COUNTRY_HEADER);
  return requestConsent(answer, country) === "granted";
}

/**
 * The AdSense units for one blog article (lib/ads/adsense-config.ts), for the
 * article pages only: one in-article unit before the body's second section (components/blog-article.tsx), one display
 * unit after the body. Null when AdSense is off. With the publisher set and
 * no unit ids yet, only the loader (after consent).
 *
 * Whether the visitor already accepted cookies is read here, from the same
 * cookie the banner writes, so the reserved space is in the first HTML (no
 * layout shift); the components follow the banner live after that.
 */
export async function articleAds(locale: Locale): Promise<ArticleAds | null> {
  // Written out so Next inlines each one at build, as in the browser bundle.
  const config = adsenseConfig({
    NEXT_PUBLIC_ADSENSE_CLIENT: process.env.NEXT_PUBLIC_ADSENSE_CLIENT,
    NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_TOP: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_TOP,
    NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_END: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_END,
  });
  if (!config.client) return null;
  const consented = await requestConsented();
  const label = BLOG_CHROME[locale].advertisement;
  const { top, end } = config.slots;
  return {
    top: top ? (
      <AdsenseSlot client={config.client} slot={top} format="in-article" label={label} consented={consented} />
    ) : (
      <AdsenseLoader client={config.client} consented={consented} />
    ),
    end: end ? <AdsenseSlot client={config.client} slot={end} format="display" label={label} consented={consented} /> : null,
  };
}

/**
 * The Network's in-feed unit (Daniel, 2026-12-04: "where you see
 * advertisement banner on the network feed that will be adsense banner"):
 * the SAME display unit as the end of a blog article (the "end" slot), drawn
 * by the same component - after consent only, nothing when AdSense is off or
 * the slot is not set. The CSP allows it on the Network's pages
 * (lib/ads/adsense-config.ts isNetworkPath).
 */
export async function networkFeedAd(locale: Locale): Promise<ReactNode | null> {
  const config = adsenseConfig({
    NEXT_PUBLIC_ADSENSE_CLIENT: process.env.NEXT_PUBLIC_ADSENSE_CLIENT,
    NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_TOP: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_TOP,
    NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_END: process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE_END,
  });
  if (!config.client || !config.slots.end) return null;
  const consented = await requestConsented();
  return <AdsenseSlot client={config.client} slot={config.slots.end} format="display" label={BLOG_CHROME[locale].advertisement} consented={consented} />;
}
