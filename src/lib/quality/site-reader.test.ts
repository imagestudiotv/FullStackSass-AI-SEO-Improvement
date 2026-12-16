import { describe, expect, it, vi } from "vitest";

import { CrawlError, type PageSnapshot } from "@/lib/websites/crawl";

import { MAX_PAGES, PAGE_CHARS, SHOP_MAX_PAGES, TOTAL_CHARS, onlyHomepageReason, pickKeyPages, readKeyPages, readSite, roleOf, sameSite } from "./site-reader";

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

describe("readSite, the wider reading", () => {
  const home = (paths: string[], over: Partial<PageSnapshot> = {}) => snapshot(HOME, { internalUrls: paths.map((path) => `${HOME}${path}`), ...over });

  it("asks the sitemap for a kind of page the homepage does not link to, however many other links it has", async () => {
    const page = home(["despre-noi", "servicii", "blog/a", "blog/b", "blog/c"], { lang: "ro" });
    const sitemapUrls = vi.fn(async () => [`${HOME}preturi`, `${HOME}contact`]);
    const fetchPage = async (url: string) => snapshot(url);
    expect((await readSite(page, { fetchPage, sitemapUrls })).counts).toMatchObject({ missing: "pricing,contact", fromSitemap: 0 });
    expect(sitemapUrls).not.toHaveBeenCalled();
    const { pages, counts } = await readSite(page, { fetchPage, sitemapUrls, wide: true });
    expect(pages.map((read) => read.role)).toEqual(expect.arrayContaining(["pricing", "contact"]));
    expect(counts).toMatchObject({ missing: "", fromSitemap: 2, read: counts.picked });
  });

  it("samples a shop: its categories, some products and the prices, inside the page and text limits", async () => {
    const paths = [
      "cart", "checkout", "contact", "about", "price-list",
      ...Array.from({ length: 30 }, (_, i) => `collections/c${i}`),
      ...Array.from({ length: 300 }, (_, i) => `products/p${i}`),
    ];
    const { pages, counts } = await readSite(home(paths), {
      wide: true, sitemapUrls: async () => [], fetchPage: async (url) => snapshot(url, { text: "t".repeat(PAGE_CHARS) }),
    });
    const of = (role: string) => pages.filter((page) => page.role === role).length;
    expect([of("category"), of("product"), of("pricing"), of("contact"), of("about")]).toEqual([5, 4, 1, 1, 1]);
    expect(pages.length - 1).toBeLessThanOrEqual(SHOP_MAX_PAGES);
    expect(pages.reduce((sum, page) => sum + page.text.length, 0)).toBeLessThanOrEqual(TOTAL_CHARS);
    expect(counts).toMatchObject({ shop: true, refused: 2, overLimit: 25 + 296 });
  });

  it("asks once more after a passing failure, never after a refusal, and says why only the homepage was read", async () => {
    const tries = new Map<string, number>();
    const answer = (failures: Record<string, Error>, times: number) => async (url: string) => {
      const path = url.slice(HOME.length);
      tries.set(path, (tries.get(path) ?? 0) + 1);
      if (failures[path] && (tries.get(path) as number) <= times) throw failures[path];
      return snapshot(url);
    };
    const sitemapUrls = async () => [];
    const refused = new CrawlError("no", "http_error", 403);
    const busy = new CrawlError("busy", "http_error", 503);
    const first = await readSite(home(["about", "contact"]), { wide: true, sitemapUrls, fetchPage: answer({ about: busy, contact: refused }, 1) });
    expect(first.pages.map((page) => page.role)).toEqual(["home", "about"]);
    expect([tries.get("about"), tries.get("contact")]).toEqual([2, 1]);
    expect(first.counts).toMatchObject({ read: 1, blocked: 1, failed: 0 });

    const only = async (paths: string[], fetchPage: (url: string) => Promise<PageSnapshot>) =>
      onlyHomepageReason((await readSite(home(paths), { wide: true, sitemapUrls, fetchPage })).counts);
    expect(await only([], async (url) => snapshot(url))).toBe("no_links");
    expect(await only(["x1"], async (url) => snapshot(url))).toBe("no_known_pages");
    expect(await only(["about"], async () => Promise.reject(refused))).toBe("blocked");
    expect(await only(["about"], async () => Promise.reject(busy))).toBe("not_answering");
    expect(await only(["about"], async (url) => snapshot(url, { text: "" }))).toBe("no_text");
  });
});
