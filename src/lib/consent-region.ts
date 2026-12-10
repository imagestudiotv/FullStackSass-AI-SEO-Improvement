/**
 * Showing the cookie notice only where the law asks for it (client,
 * 2026-12-08: "the big cookie box gone"). OFF by default: the notice shows to
 * every visitor, as before.
 *
 * NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu turns it on: the notice is shown only
 * to visitors in the EU, the rest of the EEA (Iceland, Liechtenstein,
 * Norway), the United Kingdom and Switzerland, whose cookie rules (ePrivacy
 * Directive and GDPR, UK PECR, Swiss FADP) need the question before Google
 * Analytics, Google Ads, the Meta Pixel or AdSense may set cookies. The
 * country comes from Vercel's geolocation header (x-vercel-ip-country) through
 * /api/consent-region, because the public pages are prebuilt and cannot read
 * it themselves.
 *
 * OUTSIDE those countries consent is GRANTED by default and the notice is
 * not shown (owner's decision "option B", 2026-12-09): Google Analytics,
 * Google Ads (Consent Mode "granted"), the Meta Pixel and personalised
 * AdSense run as after Accept. That default is never stored as an answer -
 * no consent cookie is written for it - and it is told apart from Accept
 * everywhere (lib/consent.ts readAnswer vs readConsent): "Cookie settings"
 * in the footer still opens the notice, and the visitor's own Decline (or
 * Accept) is stored as always and wins over the default from then on.
 * When the country is unknown (no header, a failed request) the notice
 * shows and nothing is granted: asking when not needed is safe, not asking
 * when needed is not. With the flag off nothing here changes anything.
 *
 * NO IMPORTS: read by the browser bundle (components/consent-banner.tsx).
 */

/** EU 27, then the EEA's Iceland, Liechtenstein and Norway, the United Kingdom and Switzerland (ISO 3166-1 alpha-2, as Vercel sends them). */
export const CONSENT_NOTICE_COUNTRIES: ReadonlySet<string> = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO",
  "GB", "CH",
]);

/** Whether this deployment shows the notice only in those countries. Anything but "eu" keeps today's behaviour. */
export function consentNoticeRegionOnly(raw: string | undefined): boolean {
  return raw?.trim().toLowerCase() === "eu";
}

/** Whether a visitor from this country is asked. Unknown or malformed: asked. */
export function asksInCountry(country: string | null | undefined): boolean {
  const code = country?.trim().toUpperCase() ?? "";
  if (!/^[A-Z]{2}$/.test(code)) return true;
  // Greece is "GR" in ISO but "EL" in some EU statistics; the United Kingdom sometimes "UK".
  if (code === "EL" || code === "UK") return true;
  return CONSENT_NOTICE_COUNTRIES.has(code);
}

/** Where the visitor is, as far as the notice cares: asked, not asked, or not known yet (the request is on its way). */
export type NoticeRegion = "ask" | "skip" | "pending";

/**
 * Whether the notice is on screen. `consent` is the visitor's own stored
 * answer (never the region default): null for none yet, "unknown" before
 * the browser has read it (the server's render).
 */
export function noticeVisible({
  hasWords,
  reopened,
  asks,
  consent,
  region,
}: {
  hasWords: boolean;
  /** "Cookie settings" was pressed: shown to anyone, anywhere. */
  reopened: boolean;
  /** The deployment has a tag to ask about. */
  asks: boolean;
  consent: "granted" | "denied" | null | "unknown";
  region: NoticeRegion;
}): boolean {
  if (!hasWords) return false;
  if (reopened) return true;
  return asks && consent === null && region === "ask";
}

/** The answer of /api/consent-region, kept for the visit so it is asked once (sessionStorage). */
export const CONSENT_REGION_STORAGE_KEY = "repget-consent-region";

/** Vercel's geolocation header: the visitor's country (ISO 3166-1 alpha-2), absent outside Vercel. */
export const COUNTRY_HEADER = "x-vercel-ip-country";

type Answer = "granted" | "denied";

/**
 * The default for a visitor who has not answered: "granted" when the region
 * rule is on and they are known to be outside the countries asked; null
 * (no default - wait for an answer) otherwise: the flag off, a country that
 * is asked, a country not known or not looked up yet.
 */
export function regionDefault(regionOnly: boolean, region: NoticeRegion): "granted" | null {
  return regionOnly && region === "skip" ? "granted" : null;
}

/** The same default from a request's country (the server's side: lib/conversions, components/ads/article-ads.tsx). */
export function regionDefaultForCountry(regionOnly: boolean, country: string | null | undefined): "granted" | null {
  return regionDefault(regionOnly, asksInCountry(country) ? "ask" : "skip");
}

/** The consent the tags follow: the visitor's own answer always; without one, the region default. */
export function effectiveConsent(answer: Answer | null, fallback: "granted" | null): Answer | null {
  return answer ?? fallback;
}

/**
 * effectiveConsent on the server, for a request: its stored answer, else the
 * default for its country. The flag is read at build time, as in the browser.
 */
export function requestConsent(
  answer: Answer | null,
  country: string | null | undefined,
  regionOnly: boolean = consentNoticeRegionOnly(process.env.NEXT_PUBLIC_CONSENT_NOTICE_REGION),
): Answer | null {
  return effectiveConsent(answer, regionDefaultForCountry(regionOnly, country));
}
