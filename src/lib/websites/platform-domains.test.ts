import { describe, expect, it } from "vitest";

import { isPlatformDomain } from "./platform-domains";
import { InvalidUrlError, normalizeWebsiteUrl } from "./url";

describe("isPlatformDomain", () => {
  it("knows the platforms, their subdomains, hosted addresses and country sites", () => {
    for (const domain of [
      "shopify.com",
      "www.shopify.com",
      "https://Shopify.com/pricing",
      "my-store.myshopify.com",
      "wix.com",
      "someone.wixsite.com",
      "squarespace.com",
      "tiktok.com",
      "facebook.com",
      "m.facebook.com",
      "instagram.com",
      "linkedin.com",
      "youtube.com",
      "x.com",
      "twitter.com",
      "google.com",
      "google.it",
      "amazon.com",
      "amazon.co.uk",
      "amazon.de",
      "blog.blogspot.com",
      "name.wordpress.com",
    ]) {
      expect(isPlatformDomain(domain), domain).toBe(true);
    }
  });

  it("leaves customers' own websites alone, look-alikes included", () => {
    for (const domain of ["imagestudio.com", "shopify-experts.it", "myshopifyguide.com", "x.company.com", "googleads-agency.com", "wixstudio-designs.ro", "", null]) {
      expect(isPlatformDomain(domain), String(domain)).toBe(false);
    }
  });

  it("is the same list the add-website form refuses", () => {
    expect(() => normalizeWebsiteUrl("https://facebook.com")).toThrow(InvalidUrlError);
    expect(normalizeWebsiteUrl("my-store.myshopify.com").domain).toBe("my-store.myshopify.com");
  });
});
