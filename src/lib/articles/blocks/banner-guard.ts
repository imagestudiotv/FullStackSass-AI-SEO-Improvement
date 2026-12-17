import type { VerifiedOffer } from "@/lib/articles/guard-types";

import { BANNER_LIMITS, type BannerWords } from "./banner-html";
import { httpUrl } from "./look";
import { claimsNothing, offerStatement, ownWordsProblem, type OwnWords } from "./own-words";
import { ownBlockWords } from "./own-words-i18n";

/**
 * The banners' words in a guarded article: the words written for it
 * (banner-text.ts), each kept only when own-words.ts finds nothing wrong with
 * it, else a line built from the offer itself, else the neutral wording. Pure.
 */

export type BannerGuard = {
  brandName: string;
  /** The offer the banner is about; null when no verified offer matches the article. */
  offer: VerifiedOffer | null;
  /** The button opens the offer's own page. */
  toOfferPage: boolean;
  /** What the texts are checked against: that offer, and the business's own statements. */
  own: OwnWords;
};

export const BANNER_HEADER_MAX = 140;

/**
 * The offer the banner promotes, and the address of its page: the first one
 * with a page on the customer's own website, else the first. An address on
 * any other host is never used.
 */
export function bannerOffer(offers: readonly VerifiedOffer[], siteHosts: ReadonlySet<string>): { offer: VerifiedOffer | null; url: string | null } {
  const ownPage = (offer: VerifiedOffer): string | null => {
    const url = httpUrl(offer.url);
    if (!url) return null;
    const parsed = new URL(url);
    return siteHosts.has(parsed.hostname.toLowerCase().replace(/\.$/, "")) && !parsed.username && !parsed.port ? url : null;
  };
  const offer = offers.find((item) => ownPage(item) !== null) ?? offers[0] ?? null;
  return { offer, url: offer ? ownPage(offer) : null };
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
const sentence = (text: string) => (/[.!?…]$/u.test(text) ? text : `${text}.`);

export function groundedBannerWords(written: BannerWords | null, guard: BannerGuard, language: string | null): BannerWords {
  const { offer, own, brandName: name } = guard;
  const words = ownBlockWords(language);
  const ok = (text: string, max: number) => text.length <= max && ownWordsProblem(text, own) === null;
  const first = (texts: (string | null | undefined)[], max: number) => texts.find((text): text is string => Boolean(text) && ok(text!, max)) ?? null;

  const offerName = offer?.name.replace(/\s+/g, " ").trim() || null;
  const price = offer?.price?.replace(/\s+/g, " ").trim() || null;
  // The page's own words, when they fit and hold nothing that goes out of date (a holiday, "today only").
  const quote = offer ? offerStatement(offer) : null;
  const details = guard.toOfferPage ? words.details(name) : null;
  const inFull = quote && claimsNothing(quote) ? `${name}: ${quote}` : null;

  const label = first([written?.label], BANNER_LIMITS.label);
  const tagline = first([written?.tagline], BANNER_LIMITS.tagline);
  return {
    ...(label ? { label } : {}),
    ...(tagline ? { tagline } : {}),
    headerLine: first(
      [
        written?.headerLine,
        offerName && price ? sentence(`${words.offerAt(offerName, name)}: ${price}`) : null,
        inFull ? sentence(inFull) : null,
        offerName ? sentence(words.offerAt(offerName, name)) : null,
      ],
      BANNER_HEADER_MAX,
    ) ?? words.neutral?.headerLine(name) ?? null,
    footerHeadline: first([written?.footerHeadline, offerName ? capital(offerName) : null], BANNER_LIMITS.headline) ?? words.neutral?.footerHeadline ?? null,
    footerLine: first(
      [
        written?.footerLine,
        offerName && price ? [sentence(`${capital(offerName)}: ${price}`), details].filter(Boolean).join(" ") : null,
        details,
      ],
      BANNER_LIMITS.line,
    ) ?? words.neutral?.footerLine(name) ?? null,
    buttonText: first([written?.buttonText, guard.toOfferPage ? words.seeDetails : null], BANNER_LIMITS.button) ?? words.neutral?.button(name) ?? null,
  };
}
