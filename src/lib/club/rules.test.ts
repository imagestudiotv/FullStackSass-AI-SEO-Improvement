import { createRequire } from "node:module";

import { describe, expect, it } from "vitest";

import { isNetworkPath } from "@/lib/ads/adsense-config";
import { PREFIXED_LOCALES } from "@/lib/i18n/config";
import { siteUrl } from "@/lib/site-url";
import { NETWORK_ROUTE_LOCALES, networkRedirects, networkRewrites } from "@/lib/seo/network-routes";

import { badgeLinksToRepget } from "./badge-rules";
import { resolveDofollow } from "./dofollow-rules";
import { allocateHandle, domainLabel, handleFromName, isListableWebsite, isPlatformHost, isValidHandle, profileWebsiteUrl, slugifyHandle } from "./handles";
import { hideToken, verifyHideToken } from "./hide-token";
import { explorePath, isDofollow, profileLinkRel, profilePath } from "./links";

/**
 * The Network's pure rules (docs/network.md): handles, which websites are
 * listed, the dofollow resolution and the rel it gives, the badge check,
 * the one-click hide token, and the address rules as Next reads them.
 */

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-04T12:00:00Z");

describe("handles", () => {
  it("are made from the business name, accents and symbols folded", () => {
    expect(slugifyHandle("Image Studio")).toBe("image-studio");
    expect(slugifyHandle("Café Señor & Co.")).toBe("cafe-senor-and-co");
    expect(slugifyHandle("  --Ünïcode!!  ")).toBe("unicode");
    expect(handleFromName("Dumitru Culiuc", "dumitruculiuc.example")).toBe("dumitru-culiuc");
  });

  it("fall back to the domain's first label, and avoid reserved words", () => {
    expect(handleFromName(null, "www.acme-shop.co.uk")).toBe("acme-shop");
    expect(handleFromName("!!!", "beta.example.com")).toBe("beta");
    expect(handleFromName("Admin", null)).toBe("admin-site");
    expect(domainLabel("https://www.image-studio.com/path")).toBe("image-studio");
    expect(handleFromName("", "")).toBeNull();
  });

  it("are deduplicated with a number", () => {
    expect(allocateHandle("acme", new Set())).toBe("acme");
    expect(allocateHandle("acme", new Set(["acme"]))).toBe("acme-2");
    expect(allocateHandle("acme", new Set(["acme", "acme-2"]))).toBe("acme-3");
    const long = "a".repeat(40);
    const next = allocateHandle(long, new Set([long]));
    expect(next.length).toBeLessThanOrEqual(40);
    expect(isValidHandle(next)).toBe(true);
  });

  it("are checked for format and reserved words", () => {
    for (const ok of ["ab", "image-studio", "a1-b2"]) expect(isValidHandle(ok), ok).toBe(true);
    for (const bad of ["a", "-ab", "ab-", "a--b", "Image", "a b", "admin", "network", "x".repeat(41)]) expect(isValidHandle(bad), bad).toBe(false);
  });
});

describe("listable websites", () => {
  it("leave out social networks and platforms (Daniel, 2026-12-08: a vm.tiktok.com profile)", () => {
    for (const domain of ["vm.tiktok.com", "tiktok.com", "www.facebook.com", "m.facebook.com", "instagram.com", "linkedin.com", "youtube.com", "x.com", "twitter.com", "apps.shopify.com", "shopify.com", "linktr.ee"]) {
      expect(isListableWebsite({ domain, brandName: "Acme", status: "ready" }), domain).toBe(false);
    }
    // A store on its own subdomain is the member's website; a look-alike domain is not the platform.
    for (const domain of ["acme.myshopify.com", "mytiktok.com", "x-ray.com", "facebookmarketing.agency"]) {
      expect(isListableWebsite({ domain, brandName: "Acme", status: "ready" }), domain).toBe(true);
    }
    expect(isPlatformHost("VM.TikTok.com.")).toBe(true);
    expect(isPlatformHost("")).toBe(false);
  });

  it("leave out test and broken ones (Daniel: failed, no domain, 'test', '<h1>TEST</h1>')", () => {
    expect(isListableWebsite({ domain: "imagestudio.com", brandName: "Image Studio", status: "ready" })).toBe(true);
    expect(isListableWebsite({ domain: "acme.com", brandName: null, status: "pending" })).toBe(true);
    expect(isListableWebsite({ domain: "acme.com", brandName: "Acme", status: "failed" })).toBe(false);
    expect(isListableWebsite({ domain: "", brandName: "Acme", status: "ready" })).toBe(false);
    expect(isListableWebsite({ domain: "acme.com", brandName: "<h1>TEST</h1>", status: "ready" })).toBe(false);
    expect(isListableWebsite({ domain: "acme.com", brandName: "Test site", status: "ready" })).toBe(false);
    expect(isListableWebsite({ domain: "test.acme.com", brandName: "Acme", status: "ready" })).toBe(false);
    expect(isListableWebsite({ domain: "localhost", brandName: "Acme", status: "ready" })).toBe(false);
    expect(isListableWebsite({ domain: "shop.example", brandName: "Acme", status: "ready" })).toBe(false);
    // "contest" or "attestation" are not "test".
    expect(isListableWebsite({ domain: "contest-photos.com", brandName: "Attestation Lab", status: "ready" })).toBe(true);
  });

  it("only keep http(s) websites", () => {
    expect(profileWebsiteUrl("acme.com")).toBe("https://acme.com/");
    expect(profileWebsiteUrl("javascript:alert(1)")).toBeNull();
    expect(profileWebsiteUrl("ftp://acme.com")).toBeNull();
    expect(profileWebsiteUrl("")).toBeNull();
  });
});

describe("dofollow", () => {
  const base = { paid: false, periodEnd: null, purchasedForever: false, purchasedUntil: null, badgeOk: false, badgeCheckedAt: null };

  it("comes from a paid plan first, then a purchase, then the badge", () => {
    const periodEnd = new Date(NOW.getTime() + 10 * DAY);
    expect(resolveDofollow({ ...base, paid: true, periodEnd, badgeOk: true, badgeCheckedAt: NOW }, NOW)).toEqual({ source: "plan", until: new Date(periodEnd.getTime() + 3 * DAY) });
    expect(resolveDofollow({ ...base, purchasedForever: true, badgeOk: true, badgeCheckedAt: NOW }, NOW)).toEqual({ source: "purchase", until: null });
    const year = new Date(NOW.getTime() + 365 * DAY);
    expect(resolveDofollow({ ...base, purchasedUntil: year }, NOW)).toEqual({ source: "purchase", until: year });
    expect(resolveDofollow({ ...base, badgeOk: true, badgeCheckedAt: NOW }, NOW)).toEqual({ source: "badge", until: new Date(NOW.getTime() + 10 * DAY) });
    expect(resolveDofollow(base, NOW)).toEqual({ source: "none", until: null });
  });

  it("ends by itself: an expired purchase or a stale badge check is nofollow", () => {
    expect(resolveDofollow({ ...base, purchasedUntil: new Date(NOW.getTime() - DAY) }, NOW).source).toBe("none");
    expect(resolveDofollow({ ...base, badgeOk: true, badgeCheckedAt: new Date(NOW.getTime() - 11 * DAY) }, NOW).source).toBe("none");
    expect(isDofollow({ source: "plan", until: new Date(NOW.getTime() - 1) }, false, NOW)).toBe(false);
    expect(isDofollow({ source: "badge", until: new Date(NOW.getTime() + DAY) }, false, NOW)).toBe(true);
    expect(isDofollow({ source: "purchase", until: null }, false, NOW)).toBe(true);
    expect(isDofollow({ source: "none", until: null }, false, NOW)).toBe(false);
  });

  it("is switched off for everyone by the admin switch", () => {
    expect(isDofollow({ source: "plan", until: new Date(NOW.getTime() + DAY) }, true, NOW)).toBe(false);
    expect(isDofollow({ source: "purchase", until: null }, true, NOW)).toBe(false);
  });

  it("means no rel at all; nofollow otherwise", () => {
    expect(profileLinkRel(true)).toBeUndefined();
    expect(profileLinkRel(false)).toBe("nofollow ugc noopener");
  });

  // 10 Dec: RepGet's own profile linked repget.com with nofollow ugc.
  it("always follows a link to RepGet itself, with or without www", () => {
    const host = new URL(siteUrl()).hostname.replace(/^www\./, "");
    expect(profileLinkRel(false, `https://www.${host}/`)).toBeUndefined();
    expect(profileLinkRel(false, `https://${host}/pricing`)).toBeUndefined();
    expect(profileLinkRel(false, `https://${host}.example.com/`)).toBe("nofollow ugc noopener");
    expect(profileLinkRel(false, "not a url")).toBe("nofollow ugc noopener");
    expect(profileLinkRel(false, null)).toBe("nofollow ugc noopener");
  });
});

describe("the badge check", () => {
  it("finds a link to repget.com in any form", () => {
    expect(badgeLinksToRepget('<footer><a href="https://www.repget.com/@acme">RepGet</a></footer>')).toBe(true);
    expect(badgeLinksToRepget("<a class=x href='http://repget.com'>x</a>")).toBe(true);
    expect(badgeLinksToRepget('<a href="//www.repget.com/network" rel="nofollow">x</a>')).toBe(true);
  });

  it("does not count other hosts, look-alikes or text", () => {
    expect(badgeLinksToRepget('<a href="https://repget.com.evil.example/">x</a>')).toBe(false);
    expect(badgeLinksToRepget('<a href="https://notrepget.com/">x</a>')).toBe(false);
    expect(badgeLinksToRepget("<p>Visit repget.com</p>")).toBe(false);
    expect(badgeLinksToRepget('<img src="https://www.repget.com/logo.png">')).toBe(false);
  });
});

describe("the hide link", () => {
  it("names the workspace it was made for, and nothing forged", () => {
    const token = hideToken("org_123", "secret")!;
    expect(verifyHideToken(token, "secret")).toBe("org_123");
    expect(verifyHideToken(token, "other-secret")).toBeNull();
    expect(verifyHideToken(`${token}x`, "secret")).toBeNull();
    expect(verifyHideToken(token.replace(/^[^.]+/, Buffer.from("org_999").toString("base64url")), "secret")).toBeNull();
    expect(verifyHideToken("", "secret")).toBeNull();
    expect(hideToken("org_123", null)).toBeNull();
  });
});

describe("addresses", () => {
  it("are /@handle and /network/explore, under each language's prefix", () => {
    expect(profilePath("en", "image-studio")).toBe("/@image-studio");
    expect(profilePath("it", "image-studio")).toBe("/it/@image-studio");
    expect(explorePath("de", { q: "photo", category: undefined })).toBe("/de/network/explore?q=photo");
  });

  it("carry the feed's AdSense unit (CSP) on the Network's pages only", () => {
    for (const path of ["/network", "/network/explore", "/it/network", "/@acme", "/de/@acme", "/post/abc", "/fr/post/abc"]) expect(isNetworkPath(path), path).toBe(true);
    for (const path of ["/", "/pricing", "/networking", "/blog", "/posts", "/post"]) expect(isNetworkPath(path), path).toBe(false);
  });

  it("know every prefixed language", () => {
    expect([...NETWORK_ROUTE_LOCALES].sort()).toEqual([...PREFIXED_LOCALES].sort());
  });

  // Next's own matcher, so the rules are tested as Next reads them.
  const require = createRequire(import.meta.url);
  const { getPathMatch } = require("next/dist/shared/lib/router/utils/path-match") as {
    getPathMatch: (source: string, options: { removeUnnamedParams: boolean; strict: boolean }) => (path: string) => Record<string, string> | false;
  };
  const { prepareDestination } = require("next/dist/shared/lib/router/utils/prepare-destination") as {
    prepareDestination: (args: { appendParamsToQuery: boolean; destination: string; params: Record<string, string>; query: Record<string, string> }) => {
      parsedDestination: { pathname: string };
    };
  };
  const resolve = (rules: { source: string; destination: string }[], path: string) => {
    for (const rule of rules) {
      const params = getPathMatch(rule.source, { removeUnnamedParams: true, strict: true })(path);
      if (!params) continue;
      return prepareDestination({ appendParamsToQuery: false, destination: rule.destination, params, query: {} }).parsedDestination.pathname;
    }
    return null;
  };

  it("rewrite /@handle to the profile page, in every language", () => {
    expect(resolve(networkRewrites(), "/@image-studio")).toBe("/network/u/image-studio");
    expect(resolve(networkRewrites(), "/it/@image-studio")).toBe("/it/network/u/image-studio");
    expect(resolve(networkRewrites(), "/@a")).toBeNull();
    expect(resolve(networkRewrites(), "/xx/@acme")).toBeNull();
    expect(resolve(networkRewrites(), "/pricing")).toBeNull();
  });

  it("send /discover to the Network for good, in every language", () => {
    expect(networkRedirects().every((rule) => rule.permanent)).toBe(true);
    expect(resolve(networkRedirects(), "/discover")).toBe("/network/explore");
    expect(resolve(networkRedirects(), "/fr/discover")).toBe("/fr/network/explore");
    expect(resolve(networkRedirects(), "/discover/image-studio")).toBe("/@image-studio");
    expect(resolve(networkRedirects(), "/ro/discover/dumitru-culiuc")).toBe("/ro/@dumitru-culiuc");
  });
});
