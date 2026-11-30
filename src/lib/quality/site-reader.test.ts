import { describe, expect, it, vi } from "vitest";

import type { PageSnapshot } from "@/lib/websites/crawl";

import { MAX_PAGES, PAGE_CHARS, TOTAL_CHARS, pickKeyPages, readKeyPages, roleOf, sameSite } from "./site-reader";

/** A page as fetchHomepage returns it; only the fields the reader uses matter. */
function snapshot(url: string, over: Partial<PageSnapshot> = {}): PageSnapshot {
  return {
    finalUrl: url,
    statusCode: 200,
    title: `Title of ${url}`,
    metaDescription: null,
    ogSiteName: null,
    lang: "it",
    h1: null,
    headings: [],
    text: `Text of ${url}. `.repeat(10),
    internalLinks: [],
    externalHosts: [],
    wordCount: 100,
    internalUrls: [],
    images: [],
    canonical: null,
    h1Count: 1,
    noindex: false,
    htmlBytes: 1000,
    faviconUrl: null,
    ogImageUrl: null,
    platformSignals: [],
    ...over,
  };
}

const HOME = "https://studio.example/";

describe("roleOf", () => {
  it("names key pages from their address, in the five languages", () => {
    expect(roleOf("https://studio.example/chi-siamo")).toBe("about");
    expect(roleOf("https://studio.example/about-us/")).toBe("about");
    expect(roleOf("https://studio.example/servizi/video-matrimonio")).toBe("services");
    expect(roleOf("https://studio.example/leistungen")).toBe("services");
    expect(roleOf("https://studio.example/prezzi")).toBe("pricing");
    expect(roleOf("https://studio.example/contacto")).toBe("contact");
    expect(roleOf("https://studio.example/portfolio")).toBe("work");
    expect(roleOf("https://studio.example/blog/come-scegliere-un-videografo")).toBe("blog");
    expect(roleOf("https://studio.example/2026/05/un-post")).toBe("blog");
  });

  it("skips lists, legal pages, files and pages it cannot name", () => {
    expect(roleOf("https://studio.example/blog")).toBeNull();
    expect(roleOf("https://studio.example/privacy-policy")).toBeNull();
    expect(roleOf("https://studio.example/cart")).toBeNull();
    expect(roleOf("https://studio.example/wp-content/x.pdf")).toBeNull();
    expect(roleOf("https://studio.example/aboutique")).toBeNull();
    expect(roleOf("https://studio.example/")).toBeNull();
  });
});

describe("pickKeyPages", () => {
  it("keeps the same site only (its www twin included), never the homepage, one of each kind first", () => {
    const picked = pickKeyPages(
      [
        "https://studio.example/",
        "https://other.example/about",
        "https://www.studio.example/about#team",
        "https://studio.example/about?x=1",
        "http://127.0.0.1/contact",
        ...Array.from({ length: 8 }, (_, i) => `https://studio.example/blog/post-${i}`),
        "https://studio.example/services",
        "https://studio.example/contact",
      ],
      HOME,
    );
    expect(picked.map((p) => p.url)).toEqual([
      // Round one: one of each kind; then the second About and the remaining posts.
      "https://www.studio.example/about",
      "https://studio.example/services",
      "https://studio.example/contact",
      "https://studio.example/blog/post-0",
      "https://studio.example/about",
      "https://studio.example/blog/post-1",
      "https://studio.example/blog/post-2",
    ]);
    expect(picked.filter((p) => p.role === "blog")).toHaveLength(3);
    expect(sameSite("https://other.example/about", HOME)).toBe(false);
  });

  it("never picks more than MAX_PAGES", () => {
    const many = ["about", "team", "services", "service/a", "service/b", "prezzi", "contact", "portfolio", "blog/a", "blog/b", "blog/c", "chi-siamo"].map(
      (path) => `https://studio.example/${path}`,
    );
    expect(pickKeyPages(many, HOME)).toHaveLength(MAX_PAGES);
  });
});

describe("readKeyPages", () => {
  it("reads the picked pages with the guarded fetch, keeps each URL with its text and skips failures and off-site redirects", async () => {
    const home = snapshot(HOME, {
      internalUrls: ["https://studio.example/chi-siamo", "https://studio.example/servizi", "https://studio.example/contatti", "https://studio.example/prezzi"],
    });
    const fetchPage = vi.fn(async (url: string) => {
      if (url.endsWith("/prezzi")) throw new Error("timeout");
      if (url.endsWith("/contatti")) return snapshot("https://elsewhere.example/contact");
      return snapshot(url, { text: "x".repeat(PAGE_CHARS * 2) });
    });
    const sitemapUrls = vi.fn(async () => []);

    const pages = await readKeyPages(home, { fetchPage, sitemapUrls });

    expect(sitemapUrls).not.toHaveBeenCalled();
    expect(pages.map((p) => [p.url, p.role])).toEqual([
      [HOME, "home"],
      ["https://studio.example/chi-siamo", "about"],
      ["https://studio.example/servizi", "services"],
    ]);
    expect(pages[1].text).toHaveLength(PAGE_CHARS);
  });

  it("reads the sitemap when the homepage links to almost nothing, and bounds the total text", async () => {
    const home = snapshot(HOME, { text: "h".repeat(TOTAL_CHARS - 7_000) });
    const sitemapUrls = vi.fn(async () => ["https://studio.example/about", "https://studio.example/services", "https://studio.example/contact"]);
    const fetchPage = vi.fn(async (url: string) => snapshot(url, { text: "p".repeat(PAGE_CHARS) }));

    const pages = await readKeyPages(home, { fetchPage, sitemapUrls });

    expect(sitemapUrls).toHaveBeenCalledOnce();
    expect(pages.reduce((sum, p) => sum + p.text.length, 0)).toBeLessThanOrEqual(TOTAL_CHARS);
    expect(pages.length).toBe(3);
  });
});
