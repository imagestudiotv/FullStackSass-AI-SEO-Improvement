import { describe, expect, it } from "vitest";

import {
  asksInCountry,
  CONSENT_NOTICE_COUNTRIES,
  consentNoticeRegionOnly,
  effectiveConsent,
  noticeVisible,
  regionDefault,
  regionDefaultForCountry,
  requestConsent,
} from "./consent-region";

/** The cookie notice only where the law asks for it, behind a flag that is off by default (lib/consent-region.ts). */

describe("the flag", () => {
  it("is off unless set to eu", () => {
    expect(consentNoticeRegionOnly(undefined)).toBe(false);
    expect(consentNoticeRegionOnly("")).toBe(false);
    expect(consentNoticeRegionOnly("1")).toBe(false);
    expect(consentNoticeRegionOnly("all")).toBe(false);
    expect(consentNoticeRegionOnly("eu")).toBe(true);
    expect(consentNoticeRegionOnly(" EU ")).toBe(true);
  });
});

describe("the countries asked", () => {
  it("are the EU 27, Iceland, Liechtenstein, Norway, the UK and Switzerland", () => {
    expect(CONSENT_NOTICE_COUNTRIES.size).toBe(32);
    for (const code of ["DE", "FR", "IT", "ES", "RO", "IE", "PL", "SE", "IS", "LI", "NO", "GB", "CH"]) expect(asksInCountry(code), code).toBe(true);
    expect(asksInCountry("de")).toBe(true);
  });

  it("are not the rest of the world", () => {
    for (const code of ["US", "CA", "BR", "IN", "AU", "JP", "MD", "UA", "TR", "RS"]) expect(asksInCountry(code), code).toBe(false);
  });

  it("include an unknown or malformed country: asking when not needed is the safe side", () => {
    for (const code of [null, undefined, "", "X", "USA", "12", "EL", "UK"]) expect(asksInCountry(code), String(code)).toBe(true);
  });
});

describe("when the notice is on screen", () => {
  const base = { hasWords: true, reopened: false, asks: true, consent: null, region: "ask" } as const;

  it("asks a visitor with no answer, as before, while the flag is off (region ask)", () => {
    expect(noticeVisible(base)).toBe(true);
  });

  it("not after an answer, before the browser has read it, or with nothing to ask about", () => {
    expect(noticeVisible({ ...base, consent: "granted" })).toBe(false);
    expect(noticeVisible({ ...base, consent: "denied" })).toBe(false);
    expect(noticeVisible({ ...base, consent: "unknown" })).toBe(false);
    expect(noticeVisible({ ...base, asks: false })).toBe(false);
    expect(noticeVisible({ ...base, hasWords: false })).toBe(false);
  });

  it("not outside the countries (granted by default there: see below), nor while the country is being looked up", () => {
    expect(noticeVisible({ ...base, region: "skip" })).toBe(false);
    expect(noticeVisible({ ...base, region: "pending" })).toBe(false);
  });

  it("always when Cookie settings is pressed, anywhere", () => {
    expect(noticeVisible({ ...base, reopened: true, region: "skip", consent: "granted" })).toBe(true);
    expect(noticeVisible({ ...base, reopened: true, asks: false })).toBe(true);
  });
});

/** Owner's "option B" (2026-12-09): outside the countries asked, consent is granted by default; the visitor's own answer wins. */
describe("the region default", () => {
  it("is granted outside the countries asked, with the flag on", () => {
    expect(regionDefault(true, "skip")).toBe("granted");
    for (const code of ["US", "CA", "BR", "IN", "AU", "JP"]) expect(regionDefaultForCountry(true, code), code).toBe("granted");
  });

  it("is nothing in the EU/EEA, the UK and Switzerland: they are asked, unchanged", () => {
    expect(regionDefault(true, "ask")).toBeNull();
    for (const code of ["DE", "FR", "IT", "RO", "NO", "GB", "CH", "EL", "UK"]) expect(regionDefaultForCountry(true, code), code).toBeNull();
  });

  it("is nothing for an unknown country, or before it is known: the notice shows", () => {
    expect(regionDefault(true, "pending")).toBeNull();
    for (const code of [null, undefined, "", "X", "USA"]) expect(regionDefaultForCountry(true, code), String(code)).toBeNull();
    expect(noticeVisible({ hasWords: true, reopened: false, asks: true, consent: null, region: "ask" })).toBe(true);
  });

  it("is nothing with the flag off, anywhere", () => {
    expect(regionDefault(false, "skip")).toBeNull();
    expect(regionDefaultForCountry(false, "US")).toBeNull();
    expect(requestConsent(null, "US", false)).toBeNull();
    expect(requestConsent("granted", "US", false)).toBe("granted");
    expect(requestConsent("denied", "DE", false)).toBe("denied");
  });

  it("gives way to the visitor's own answer: an explicit Decline outside the EU wins", () => {
    expect(effectiveConsent("denied", "granted")).toBe("denied");
    expect(effectiveConsent("granted", null)).toBe("granted");
    expect(effectiveConsent(null, "granted")).toBe("granted");
    expect(effectiveConsent(null, null)).toBeNull();
    expect(requestConsent("denied", "US", true)).toBe("denied");
    expect(requestConsent(null, "US", true)).toBe("granted");
    expect(requestConsent(null, "DE", true)).toBeNull();
    expect(requestConsent(null, null, true)).toBeNull();
  });

  it("does not hide the notice from someone who reopens it from Cookie settings", () => {
    expect(noticeVisible({ hasWords: true, reopened: true, asks: true, consent: null, region: "skip" })).toBe(true);
  });
});
