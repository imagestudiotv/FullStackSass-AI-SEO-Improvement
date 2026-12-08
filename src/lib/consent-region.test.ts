import { describe, expect, it } from "vitest";

import { asksInCountry, CONSENT_NOTICE_COUNTRIES, consentNoticeRegionOnly, noticeVisible } from "./consent-region";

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

  it("not outside the countries, nor while the country is being looked up - and nothing is granted for it", () => {
    expect(noticeVisible({ ...base, region: "skip" })).toBe(false);
    expect(noticeVisible({ ...base, region: "pending" })).toBe(false);
  });

  it("always when Cookie settings is pressed, anywhere", () => {
    expect(noticeVisible({ ...base, reopened: true, region: "skip", consent: "granted" })).toBe(true);
    expect(noticeVisible({ ...base, reopened: true, asks: false })).toBe(true);
  });
});
