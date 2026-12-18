import { describe, expect, it } from "vitest";

import { reportedAddress } from "@/lib/google-analytics";
import { LOCALES, TRANSLATED_PATHS, languageAlternates } from "@/lib/i18n/config";
import { metaSafeAddress } from "@/lib/meta-pixel";
import { PUBLIC_PAGES } from "@/lib/seo/public-pages";

import {
  campaignParams,
  canShow,
  firstOpen,
  nextStep,
  parseAnswers,
  previousStep,
  START_STEPS,
  startSignUpHref,
  stepAddress,
  stepFromPathname,
  stepFromSegments,
  stepsFor,
  websiteCreationHref,
  type StartAnswers,
} from "./state";

/** The start funnel for ads: the order of its screens, what it remembers, and what it hands on. */

const ALL: StartAnswers = { hasWebsite: "yes", goal: "google", writer: "me", reach: "local", domain: "example.com" };
const ADS = "utm_source=google&utm_campaign=start&gclid=abc123&fbclid=xyz789";

describe("the order of the screens", () => {
  it("asks one question after another, with the customer's result before the address", () => {
    expect(stepsFor({})).toEqual(["site", "goal", "writer", "reach", "result", "website", "plan"]);
    expect(nextStep("reach", ALL)).toBe("result");
    expect(nextStep("plan", ALL)).toBeNull();
    expect(previousStep("site", ALL)).toBeNull();
    expect(previousStep("website", ALL)).toBe("result");
  });

  it("without a website: nobody is asked who writes for it, and the website screen is the last", () => {
    const none: StartAnswers = { hasWebsite: "no", goal: "ai", reach: "world" };
    expect(stepsFor(none)).toEqual(["site", "goal", "reach", "result", "website"]);
    expect(nextStep("goal", none)).toBe("reach");
    expect(firstOpen(none)).toBe("website");
    expect(canShow("plan", { ...none, domain: "example.com" })).toBe(false);
    expect(canShow("writer", none)).toBe(false);
  });

  it("a later screen opened on its own goes to the first question still open", () => {
    expect(firstOpen({})).toBe("site");
    expect(canShow("plan", {})).toBe(false);
    expect(canShow("goal", {})).toBe(false);
    expect(canShow("goal", { hasWebsite: "yes" })).toBe(true);
    expect(firstOpen({ hasWebsite: "yes", goal: "ai" })).toBe("writer");
    // Changing the mind about having a website leaves one question open.
    expect(firstOpen({ hasWebsite: "yes", goal: "ai", reach: "world" })).toBe("writer");
    for (const step of START_STEPS) expect(canShow(step, ALL), step).toBe(true);
  });
});

describe("the answers kept in the browser", () => {
  it("come back as they were", () => {
    expect(parseAnswers(JSON.stringify(ALL))).toEqual(ALL);
  });

  it("drop anything unknown or damaged", () => {
    expect(parseAnswers(null)).toEqual({});
    expect(parseAnswers("not json")).toEqual({});
    expect(parseAnswers('"text"')).toEqual({});
    expect(parseAnswers(JSON.stringify({ hasWebsite: "maybe", goal: "ai", writer: 3, domain: "x".repeat(300), other: 1 }))).toEqual({ goal: "ai" });
  });
});

describe("addresses", () => {
  it("every screen has its own, in every language, and is read back from it", () => {
    for (const locale of LOCALES) {
      for (const step of START_STEPS) {
        const path = stepAddress(locale, step);
        expect(path.startsWith(locale === "en" ? "/start" : `/${locale}/start`)).toBe(true);
        expect(stepFromPathname(path)).toBe(step);
      }
    }
    expect(stepAddress("fr", "site")).toBe("/fr/start");
    expect(stepAddress("en", "goal")).toBe("/start/goal");
  });

  it("names no screen for anything else", () => {
    expect(stepFromSegments(undefined)).toBe("site");
    expect(stepFromSegments(["goal"])).toBe("goal");
    expect(stepFromSegments(["site"])).toBeNull();
    expect(stepFromSegments(["nothing"])).toBeNull();
    expect(stepFromSegments(["goal", "more"])).toBeNull();
  });

  it("is in no sitemap and has no hreflang", () => {
    expect(TRANSLATED_PATHS.has("/start")).toBe(false);
    expect(PUBLIC_PAGES.map((page) => page.path).filter((path) => path.startsWith("/start"))).toEqual([]);
    // Its languages exist all the same.
    expect(languageAlternates("/start").ro).toBe("/ro/start");
  });
});

describe("campaign tags and tracking", () => {
  it("carries the ads' tags through every screen, and nothing else", () => {
    for (const step of START_STEPS) {
      expect(stepAddress("it", step, `?${ADS}&email=someone%40example.com`).split("?")[1]).toBe(new URLSearchParams(ADS).toString());
    }
    expect(campaignParams("a=1&b=2").toString()).toBe("");
  });

  it("every screen is one the existing analytics report, each under its own address", () => {
    const reported = new Set<string | null>();
    for (const step of START_STEPS) {
      const href = `https://www.repget.com${stepAddress("de", step, ADS)}`;
      expect(metaSafeAddress(href), step).toBe(true);
      const google = reportedAddress(href);
      expect(google).toContain("gclid=abc123");
      expect(google).toContain("utm_campaign=start");
      reported.add(google);
    }
    expect(reported.size).toBe(START_STEPS.length);
  });

  it("keeps the answers out of every address before sign-up", () => {
    for (const step of START_STEPS) expect(stepAddress("en", step, ADS)).not.toContain("example.com");
  });
});

describe("the hand-over", () => {
  it("signs up on Free with the address filled in, the campaign tags kept", () => {
    const url = new URL(startSignUpHref("en", "https://example.com/shop?a=1", "free", ADS), "https://www.repget.com");
    expect(url.pathname).toBe("/sign-up");
    expect(url.searchParams.get("gclid")).toBe("abc123");
    expect(url.searchParams.get("fbclid")).toBe("xyz789");
    const next = new URL(url.searchParams.get("next")!, "https://www.repget.com");
    expect(next.pathname).toBe("/onboarding/website");
    expect(next.searchParams.get("domain")).toBe("https://example.com/shop?a=1");
    expect(next.searchParams.get("plan")).toBe("free");
  });

  it("signs up on every plan /pricing sells, through the same onboarding step", () => {
    for (const tier of ["free", "grow", "scale", "grow_visibility"]) {
      const url = new URL(startSignUpHref("de", "example.com", tier, ADS), "https://www.repget.com");
      expect(url.pathname).toBe("/sign-up");
      const next = new URL(url.searchParams.get("next")!, "https://www.repget.com");
      expect(next.pathname).toBe("/onboarding/website");
      expect(next.searchParams.get("plan")).toBe(tier);
      expect(next.searchParams.get("domain")).toBe("example.com");
    }
  });

  it("without a website: the existing website creation page, in the same language", () => {
    expect(websiteCreationHref("fr", "utm_source=meta")).toBe("/fr/website-creation?utm_source=meta#website-type");
  });
});
