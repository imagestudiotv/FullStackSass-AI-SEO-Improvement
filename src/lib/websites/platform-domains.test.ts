import { describe, expect, it } from "vitest";

import { isNotOwnWebsite, isPlatformDomain } from "./platform-domains";
import { InvalidUrlError, normalizeWebsiteUrl } from "./url";

describe("isNotOwnWebsite", () => {
  it("refuses social profiles, their subdomains and their share links", () => {
    for (const address of [
      "tiktok.com",
      "vm.tiktok.com",
      "https://vm.tiktok.com/ZMabc123/",
      "https://www.tiktok.com/@someone",
      "m.facebook.com",
      "business.facebook.com/page",
      "fb.me",
      "lnkd.in",
      "it.linkedin.com",
      "youtu.be",
      "maps.app.goo.gl",
      "maps.google.com",
      "wa.me/40700000000",
      "WWW.Instagram.com.",
      "vt.tiktok.com",
      "linktr.ee/someone",
      "bit.ly/abc123",
      "t.me/someone",
      "discord.gg/abc",
    ]) {
      expect(isNotOwnWebsite(address), address).toBe(true);
      expect(() => normalizeWebsiteUrl(address), address).toThrow("Enter your own website, not a social profile");
      expect(isPlatformDomain(address), address).toBe(true);
    }
  });

  it("accepts websites on a builder or blog host, and names that only look alike", () => {
    for (const address of [
      "my-store.myshopify.com",
      "sites.google.com/view/my-shop",
      "name.wixsite.com",
      "name.substack.com",
      "name.wordpress.com",
      "mytiktok.com",
      "tiktok.com.example.org",
      "box.com",
      "chat.me",
      "fit.company",
      "imagestudio.com",
    ]) {
      expect(isNotOwnWebsite(address), address).toBe(false);
      expect(() => normalizeWebsiteUrl(address), address).not.toThrow();
    }
    expect(isNotOwnWebsite("")).toBe(false);
    expect(isNotOwnWebsite(null)).toBe(false);
  });
});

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
