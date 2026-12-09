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
 * OUTSIDE those countries nothing is granted: the visitor is simply not
 * asked, so the tags behave exactly as for a visitor who has not answered yet
 * (lib/google-analytics.ts tagsAllowed: nothing in "basic" consent mode,
 * cookieless measurement in "advanced"). "Cookie settings" in the footer
 * still opens the notice for anyone who wants to accept or decline.
 * When the country is unknown (no header, a failed request) the notice
 * shows: asking when not needed is safe, not asking when needed is not.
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
 * Whether the notice is on screen. `consent` is the stored answer: null for
 * none yet, "unknown" before the browser has read it (the server's render).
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
