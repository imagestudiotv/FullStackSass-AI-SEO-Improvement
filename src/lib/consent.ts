/**
 * The visitor's answer to the analytics cookie banner
 * (components/consent-banner.tsx).
 *
 * Kept in a first-party cookie of our own. Remembering a refusal needs no
 * consent (it is what makes the refusal stick), and nothing else is stored
 * in it. Six months, then the banner asks again, as the French and Italian
 * regulators expect; the version prefix lets a material change to what we
 * ask about void every earlier answer. Version 2 (October 2026) added
 * advertising measurement (Google Ads, Consent Mode v2) to what Accept
 * covers, so the analytics-only answers of version 1 are asked again.
 * Version 3 (November 2026) is version 2 plus the Meta Pixel
 * (lib/meta-pixel.ts), and is used only while the pixel is configured: an
 * Accept given before the banner named Meta is not consent to Meta.
 *
 * With NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu, a visitor known to be outside
 * the countries that are asked has consent GRANTED by default
 * (lib/consent-region.ts). That default lives in this page's memory and the
 * visit's sessionStorage only, never in the consent cookie: readAnswer() is
 * the visitor's own Accept or Decline, readConsent() what the tags follow
 * (that answer, else the default).
 *
 * NO IMPORTS but lib/consent-region.ts, itself import-free: this runs in
 * every visitor's browser, and is tested as plain functions. (The pixel test
 * below mirrors metaPixelId in lib/meta-pixel.ts.)
 */

import { CONSENT_REGION_STORAGE_KEY, consentNoticeRegionOnly, effectiveConsent, regionDefault, type NoticeRegion } from "./consent-region";

export const CONSENT_COOKIE = "repget_consent";
/** Inlined at build time, the same in the browser and on the server. */
const VERSION = /^\d{10,20}$/.test(process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "") ? "3" : "2";
/** Six months, in seconds. */
export const CONSENT_MAX_AGE = 182 * 24 * 60 * 60;

export type Consent = "granted" | "denied";

/** The stored answer in a `document.cookie` string, or null when there is none we understand. */
export function parseConsent(cookies: string): Consent | null {
  for (const part of cookies.split(";")) {
    const at = part.indexOf("=");
    if (at === -1 || part.slice(0, at).trim() !== CONSENT_COOKIE) continue;
    const value = part.slice(at + 1).trim();
    if (value === `${VERSION}.granted`) return "granted";
    if (value === `${VERSION}.denied`) return "denied";
    return null;
  }
  return null;
}

export function consentCookie(consent: Consent, secure: boolean): string {
  return `${CONSENT_COOKIE}=${VERSION}.${consent}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/**
 * The answer given on this page, for a browser that refuses cookies: without
 * it the banner would come straight back after a press. The next page load
 * asks again, which is all such a browser allows.
 */
let answered: Consent | null = null;

const CHANGE = "repget:consent-change";
const OPEN = "repget:consent-open";

/** Inlined at build time: whether the region rule (and so its default) is on. */
const REGION_ONLY = consentNoticeRegionOnly(process.env.NEXT_PUBLIC_CONSENT_NOTICE_REGION);

/** Where this visitor is, once looked up on this page (components/consent-banner.tsx); else from the visit's sessionStorage. */
let region: NoticeRegion = "pending";

function knownRegion(): NoticeRegion {
  if (region !== "pending") return region;
  try {
    const saved = window.sessionStorage.getItem(CONSENT_REGION_STORAGE_KEY);
    return saved === "ask" || saved === "skip" ? saved : "pending";
  } catch {
    return "pending";
  }
}

/** Browser only. The visitor's own answer - Accept or Decline - and never the region default. */
export function readAnswer(): Consent | null {
  try {
    return parseConsent(document.cookie) ?? answered;
  } catch {
    return answered;
  }
}

/**
 * Browser only. The consent the tags follow: the visitor's answer, else,
 * with the region rule on, "granted" for a visitor known to be outside the
 * countries asked. Null: no answer and no default (wait).
 */
export function readConsent(): Consent | null {
  return effectiveConsent(readAnswer(), REGION_ONLY ? regionDefault(REGION_ONLY, knownRegion()) : null);
}

/**
 * Whether the region rule is on, the visitor has not answered, and where
 * they are is not known yet: the consent may still become the default.
 */
export function regionPending(): boolean {
  return REGION_ONLY && readAnswer() === null && knownRegion() === "pending";
}

/**
 * Where the visitor is, from /api/consent-region (the banner looks it up).
 * Tells every listener when that changes the consent the tags follow. Stores
 * no answer: the default is not an Accept.
 */
export function setConsentRegion(found: "ask" | "skip"): void {
  region = found;
  // Told even when the visit's sessionStorage already had it: listeners that read before this page knew it (the ads) catch up.
  const fallback = regionDefault(REGION_ONLY, found);
  if (fallback && readAnswer() === null) window.dispatchEvent(new CustomEvent<Consent>(CHANGE, { detail: fallback }));
}

/** Stores the answer and tells every listener on the page (the banner, the tracker). */
export function saveConsent(consent: Consent): void {
  answered = consent;
  try {
    document.cookie = consentCookie(consent, window.location.protocol === "https:");
  } catch {
    // Cookies blocked: the answer still applies to this page.
  }
  window.dispatchEvent(new CustomEvent<Consent>(CHANGE, { detail: consent }));
}

export function onConsentChange(listener: (consent: Consent) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<Consent>).detail);
  window.addEventListener(CHANGE, handler);
  return () => window.removeEventListener(CHANGE, handler);
}

/** The "Cookie settings" links: shows the banner again so the answer can be changed. */
export function openConsentSettings(): void {
  window.dispatchEvent(new Event(OPEN));
}

export function onConsentSettingsOpen(listener: () => void): () => void {
  window.addEventListener(OPEN, listener);
  return () => window.removeEventListener(OPEN, listener);
}
