import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestDb, type TestDb } from "@/test/db";

const state = vi.hoisted(() => ({ db: null as unknown, broken: false }));
vi.mock("@/lib/db", () => ({
  db: new Proxy(
    {},
    {
      get: (_t, p) => {
        if (state.broken) throw new Error("database unavailable");
        return Reflect.get(state.db as object, p);
      },
    },
  ),
}));

/** A simulated website behind fetchPage, the one network seam. Nothing leaves the process. */
const net = vi.hoisted(() => ({
  site: new Map<string, { status: number; headers?: Record<string, string>; body?: string } | "throw">(),
  requested: [] as string[],
  delayMs: 0,
}));
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async (url: string) => {
    net.requested.push(url);
    if (net.delayMs) await new Promise((resolve) => setTimeout(resolve, net.delayMs));
    const answer = net.site.get(url);
    if (answer === "throw" || !answer) throw new Error("ETIMEDOUT");
    return new Response(answer.body ?? null, { status: answer.status, headers: answer.headers ?? {} });
  }),
}));

import { discoverSitePages, pagesForWriter, pagesToCheck } from "./site-pages";
import { siteScope } from "./link-guard";

const ORIGIN = "https://small-saas.example";
const HTML = { "content-type": "text/html; charset=utf-8" };
const XML = { "content-type": "application/xml" };
const page = (title: string, description = "") =>
  `<html><head><title>${title} | Small SaaS</title><meta name="description" content="${description}"></head><body><h1>${title}</h1></body></html>`;
const urlset = (paths: string[]) => `<urlset>${paths.map((p) => `<url><loc>${ORIGIN}${p}</loc></url>`).join("")}</urlset>`;

const TEN = ["/", "/pricing", "/api-pricing", "/example-report", "/partners", "/partners/apply", "/privacy", "/security", "/showcase", "/terms"];

function serveSmallSaas() {
  net.site.set(`${ORIGIN}/robots.txt`, { status: 200, headers: { "content-type": "text/plain" }, body: `Sitemap: ${ORIGIN}/sitemap.xml` });
  net.site.set(`${ORIGIN}/sitemap.xml`, { status: 200, headers: XML, body: urlset(TEN) });
  net.site.set(`${ORIGIN}/`, { status: 200, headers: HTML, body: page("Small SaaS", "AI visibility reports") });
  for (const path of TEN.slice(1)) {
    const name = path.slice(1).replace(/[-/]/g, " ");
    net.site.set(`${ORIGIN}${path}`, { status: 200, headers: HTML, body: page(name[0].toUpperCase() + name.slice(1), `About ${name}.`) });
  }
}

let test: TestDb;
const site = (id: string) => ({ id, url: ORIGIN, domain: "small-saas.example", sitemapUrl: null });
let n = 0;
const nextId = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  state.broken = false;
  net.site.clear();
  net.requested.length = 0;
  net.delayMs = 0;
  await test.client.exec("delete from provider_cache");
});

describe("discovering a small site's pages before its first article", () => {
  it("reads the sitemap and verifies the home page and the useful pages - never privacy, terms or apply forms", async () => {
    serveSmallSaas();
    const id = nextId();
    const result = await discoverSitePages(site(id));
    // The sitemap lists 10; the home page, /privacy and /terms are no link candidates, /partners/apply is never checked.
    expect(result).toMatchObject({ listed: 7, checked: 7, verified: 7 });
    expect(net.requested).not.toContain(`${ORIGIN}/privacy`);
    expect(net.requested).not.toContain(`${ORIGIN}/terms`);
    expect(net.requested).not.toContain(`${ORIGIN}/partners/apply`);

    // The writer gets the useful ones, best first, with what each page says it is.
    const pages = await pagesForWriter(site(id), { subject: "AI visibility tools" });
    expect(pages.map((p) => p.url)).toEqual([`${ORIGIN}/pricing`, `${ORIGIN}/api-pricing`, `${ORIGIN}/example-report`, `${ORIGIN}/showcase`]);
    expect(pages[0]).toEqual({ url: `${ORIGIN}/pricing`, title: "Pricing", description: "About pricing." });
    // No request: the writer's list comes from the cache.
    expect(net.requested.filter((url) => url.endsWith("/pricing"))).toHaveLength(1);
  });

  it("uses the home page's own links when the sitemap is missing", async () => {
    serveSmallSaas();
    net.site.delete(`${ORIGIN}/robots.txt`);
    net.site.delete(`${ORIGIN}/sitemap.xml`);
    const id = nextId();
    const result = await discoverSitePages(site(id), { navigation: [`${ORIGIN}/pricing`, `${ORIGIN}/terms`, "https://elsewhere.example/pricing"] });
    expect(result).toMatchObject({ listed: 0, navigation: 2, checked: 2, verified: 2 });
    expect(net.requested).not.toContain("https://elsewhere.example/pricing");
    expect(net.requested).not.toContain(`${ORIGIN}/terms`);
  });

  it("is bounded: at most 8 sitemap files and 15 pages checked, however big the site", async () => {
    // An index of 20 child sitemaps, 100 pages each.
    const children = Array.from({ length: 20 }, (_, i) => `${ORIGIN}/page-sitemap-${i}.xml`);
    net.site.set(`${ORIGIN}/`, { status: 200, headers: HTML, body: page("Small SaaS") });
    net.site.set(`${ORIGIN}/robots.txt`, { status: 200, body: `Sitemap: ${ORIGIN}/sitemap_index.xml` });
    net.site.set(`${ORIGIN}/sitemap_index.xml`, {
      status: 200,
      headers: XML,
      body: `<sitemapindex>${children.map((loc) => `<sitemap><loc>${loc}</loc></sitemap>`).join("")}</sitemapindex>`,
    });
    children.forEach((child, i) => {
      const paths = Array.from({ length: 100 }, (_, j) => `/products/item-${i}-${j}`);
      net.site.set(child, { status: 200, headers: XML, body: urlset(paths) });
      for (const path of paths) net.site.set(`${ORIGIN}${path}`, { status: 200, headers: HTML, body: page("Item") });
    });

    const result = await discoverSitePages(site(nextId()));
    expect(result.checked).toBeLessThanOrEqual(15);
    const sitemapRequests = net.requested.filter((url) => /robots\.txt|\.xml$/.test(url));
    expect(sitemapRequests.length).toBeLessThanOrEqual(8);
    expect(net.requested.length).toBeLessThanOrEqual(8 + 15);
  });

  it("never throws: an unreachable site or a broken database leaves nothing behind", async () => {
    // Every request fails: the home page does not answer, so no sitemap file is asked for either.
    await expect(discoverSitePages(site(nextId()))).resolves.toMatchObject({ checked: 1, verified: 0 });
    expect(net.requested).toEqual([`${ORIGIN}/`]);
    state.broken = true;
    await expect(discoverSitePages(site(nextId()))).resolves.toMatchObject({ verified: 0 });
  });

  it("stops starting sitemap requests once its time is up", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { fetchPage } = await import("@/lib/websites/fetch-page");
    const simulatedSite = vi.mocked(fetchPage).getMockImplementation();
    try {
      const start = Date.now();
      // Each request "takes" 5 s of clock.
      vi.mocked(fetchPage).mockImplementation(async (url: string) => {
        net.requested.push(url);
        vi.setSystemTime(Date.now() + 5_000);
        return new Response(null, { status: 404 });
      });
      await discoverSitePages(site(nextId()));
      // The home page, then 12 s allows three sitemap requests; the rest are never started.
      expect(net.requested.length).toBeLessThanOrEqual(4);
      expect(Date.now() - start).toBeLessThan(30_000);
    } finally {
      if (simulatedSite) vi.mocked(fetchPage).mockImplementation(simulatedSite);
      vi.useRealTimers();
    }
  });
});

describe("what is checked first", () => {
  it("the home page, then the useful pages, then the rest by depth", () => {
    const scope = siteScope({ url: ORIGIN });
    const urls = [`${ORIGIN}/blog/a/b`, `${ORIGIN}/about`, `${ORIGIN}/contact`, `${ORIGIN}/pricing`, `${ORIGIN}/login`, `${ORIGIN}/cookie-policy`];
    expect(pagesToCheck({ url: ORIGIN }, scope, urls)).toEqual([
      `${ORIGIN}/`, `${ORIGIN}/pricing`, `${ORIGIN}/contact`, `${ORIGIN}/about`, `${ORIGIN}/blog/a/b`,
    ]);
  });
});

describe("an online shop", () => {
  it("has its categories and a few products checked, not its first products only", () => {
    const products = Array.from({ length: 200 }, (_, i) => `${ORIGIN}/product/p${i}`);
    const categories = Array.from({ length: 20 }, (_, i) => `${ORIGIN}/category/range-of-platters-${i}`);
    const urls = [...products, ...categories, `${ORIGIN}/cart`, `${ORIGIN}/contact`, `${ORIGIN}/pricing`];
    const checked = pagesToCheck({ url: ORIGIN }, siteScope({ url: ORIGIN }), urls, undefined, { shop: true });
    const count = (folder: string) => checked.filter((url) => url.includes(folder)).length;
    expect([count("/category/"), count("/product/"), count("/cart"), count("/contact"), count("/pricing")]).toEqual([8, 4, 0, 1, 1]);
    // Without the option, as before.
    expect(pagesToCheck({ url: ORIGIN }, siteScope({ url: ORIGIN }), urls)).toHaveLength(15);
  });

  it("gets the page about the article's subject from the sitemap when no known page is about it", async () => {
    serveSmallSaas();
    const id = nextId();
    await discoverSitePages(site(id));
    const about = `${ORIGIN}/catering/festive-cheese-platters`;
    net.site.set(`${ORIGIN}/sitemap.xml`, { status: 200, headers: XML, body: urlset([...TEN, "/catering/festive-cheese-platters"]) });
    net.site.set(about, { status: 200, headers: HTML, body: page("Festive cheese platters") });
    const subject = "How to choose festive cheese platters";
    expect((await pagesForWriter(site(id), { subject })).map((p) => p.url)).not.toContain(about);
    expect((await pagesForWriter(site(id), { subject, topical: true }))[0].url).toBe(about);
  });
});
