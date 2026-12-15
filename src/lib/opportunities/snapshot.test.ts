import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { CrawlResult } from "@/lib/audit/crawler";
import * as schema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedOpportunitySite } from "@/test/opportunity-sites";

/** What a scan reads of a website with and without a finished Website Health check (15 Dec). Nothing is fetched. */

const state = vi.hoisted(() => ({ db: null as unknown, crawl: vi.fn(), fetch: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/audit/crawler", () => ({ crawlSite: state.crawl }));
vi.mock("@/lib/net/safe-fetch", () => ({ safeFetch: state.fetch }));
vi.mock("@/lib/site-intel/pagespeed", () => ({ runPageSpeed: async () => ({ status: "unavailable" }) }));

import { coverageOf, loadSite, OWN_READ_PAGES, readOwnPages, readSitemap, stillBroken } from "./snapshot";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  state.crawl.mockReset();
  state.fetch.mockReset().mockRejectedValue(new Error("unreachable"));
});

const page = (url: string, internalUrls: string[] = []) => ({ finalUrl: url, title: `Title ${url}`, h1: null, statusCode: 200, internalUrls });
const crawl = (count: number, extra: Partial<CrawlResult> = {}) =>
  ({ pages: Array.from({ length: count }, (_, i) => page(`https://a.test/${i}`, ["https://a.test/deep"])), failures: [], discovered: count, ...extra }) as unknown as CrawlResult;
const NO_SITEMAP = { blog: [], pages: [], complete: false };
const answers = (statuses: Record<string, number>) =>
  state.fetch.mockImplementation(async (url: string) => {
    if (!(url in statuses)) throw new Error("unreachable");
    return { status: statuses[url], ok: statuses[url] < 400, text: async () => "" };
  });

describe("loadSite", () => {
  it("uses the finished Website Health check, also while a newer one runs", async () => {
    const site = await seedOpportunitySite(test.db, { crawl: "completed" });
    await test.db.insert(schema.crawls).values({ websiteId: site.websiteId, status: "running", startedAt: new Date() });
    const loaded = await loadSite(site.websiteId);
    expect(state.crawl).not.toHaveBeenCalled();
    expect(loaded?.snapshot.pages).toHaveLength(2);
    expect(loaded?.snapshot.coverage).toMatchObject({ read: 2, complete: true });
  });

  it("without one, reads up to 10 pages itself and writes nothing", async () => {
    const site = await seedOpportunitySite(test.db);
    state.crawl.mockResolvedValue(crawl(4));
    const tables = [schema.crawls, schema.pages, schema.audits, schema.issues, schema.notifications, schema.usageEvents];
    const count = () => Promise.all(tables.map(async (table) => (await test.db.select().from(table)).length));
    const before = await count();
    const loaded = await loadSite(site.websiteId);
    expect(state.crawl).toHaveBeenCalledWith(`https://${site.domain}`, 10, expect.any(Function));
    expect(loaded?.snapshot.pages).toHaveLength(4);
    expect(loaded?.snapshot.coverage).toEqual({ read: 4, complete: true, knownUrls: ["https://a.test/deep"] });
    expect(await count()).toEqual(before);
  });

  it("without one and with a website that cannot be read, knows nothing", async () => {
    const site = await seedOpportunitySite(test.db);
    state.crawl.mockRejectedValue(new Error("blocked"));
    const loaded = await loadSite(site.websiteId);
    expect(loaded?.snapshot).toMatchObject({ homepageHtml: null, pages: [], coverage: { read: 0, complete: false, knownUrls: [] } });
  });

  it("finds the check's broken pages, which it keeps as issues, and drops the repaired ones", async () => {
    const site = await seedOpportunitySite(test.db, { crawl: "completed" });
    const [audit] = await test.db.insert(schema.audits).values({ websiteId: site.websiteId, score: 80 }).returning({ id: schema.audits.id });
    const issue = (path: string, detail: string) => ({ websiteId: site.websiteId, auditId: audit.id, type: "unreachable_page", severity: "critical", url: `https://${site.domain}/${path}`, detail: `Could not be fetched (${detail}).` });
    await test.db.insert(schema.issues).values([issue("gone", "http_error: The site returned 404"), issue("repaired", "http_error: The site returned 404"), issue("slow", "timeout: Timed out after 15000ms")]);
    answers({ [`https://${site.domain}/gone`]: 404, [`https://${site.domain}/repaired`]: 200, [`https://${site.domain}/slow`]: 404 });
    const loaded = await loadSite(site.websiteId);
    expect(loaded?.snapshot.pages.filter((row) => (row.statusCode ?? 0) >= 400).map((row) => row.url)).toEqual([`https://${site.domain}/gone`]);
    expect(loaded?.snapshot.coverage.read).toBe(2);
  });
});

describe("stillBroken", () => {
  it("keeps only pages that are gone or fail now, not refusals", async () => {
    answers({ "https://a.test/a": 404, "https://a.test/b": 403, "https://a.test/c": 503, "https://a.test/d": 500, "https://a.test/e": 200 });
    expect(await stillBroken(["a", "b", "c", "d", "e"].map((path) => `https://a.test/${path}`))).toEqual([
      { url: "https://a.test/a", statusCode: 404 },
      { url: "https://a.test/d", statusCode: 500 },
    ]);
    expect(await stillBroken(["https://a.test/unreachable"])).toEqual([]);
  });
});

describe("readOwnPages", () => {
  it("gives up at the time limit and ends the crawl itself too", async () => {
    let stopped = false;
    const slow = async (_url: string, _max: number, onProgress?: (done: number, found: number) => Promise<void>) => {
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        await onProgress?.(1, 1).catch((error) => {
          stopped = true;
          throw error;
        });
      }
    };
    expect(await readOwnPages("https://a.test", { crawl: slow as never, limitMs: 40 })).toBeNull();
    await vi.waitFor(() => expect(stopped).toBe(true));
  });
});

describe("coverageOf", () => {
  const stored = (pagesCrawled: number, pagesFound: number) => coverageOf({ stored: { pagesCrawled, pagesFound, rows: pagesCrawled }, own: null, sitemap: NO_SITEMAP }).complete;
  const own = (result: CrawlResult | null) => coverageOf({ stored: null, own: result, sitemap: NO_SITEMAP }).complete;

  it("every page is known only when a crawl ran out of links before its limit", () => {
    expect(stored(6, 6)).toBe(true);
    expect(stored(6, 7)).toBe(true);
    expect(stored(6, 20)).toBe(false);
    expect(stored(10, 24)).toBe(false);
    expect(stored(25, 40)).toBe(false);
    expect(own(crawl(4))).toBe(true);
    expect(own(crawl(OWN_READ_PAGES, { discovered: 30 }))).toBe(false);
    expect(own(crawl(4, { failures: [{ url: "https://a.test/x", reason: "timeout: Timed out" }] }))).toBe(false);
    expect(own(crawl(4, { failures: [{ url: "https://a.test/x", reason: "http_error: The site returned 404" }] }))).toBe(true);
    expect(own(crawl(0))).toBe(false);
    expect(own(null)).toBe(false);
  });

  it("or when the sitemap was read whole", () => {
    const pages = ["https://a.test/", "https://a.test/services", "https://a.test/contact"];
    expect(coverageOf({ stored: null, own: null, sitemap: { blog: [], pages, complete: true } })).toEqual({ read: 0, complete: true, knownUrls: pages });
    expect(coverageOf({ stored: null, own: null, sitemap: { blog: [], pages, complete: false } }).complete).toBe(false);
  });
});

describe("readSitemap", () => {
  const urls = (...list: string[]) => `<urlset>${list.map((url) => `<url><loc>${url}</loc></url>`).join("")}</urlset>`;
  const index = (...list: string[]) => `<sitemapindex>${list.map((url) => `<sitemap><loc>${url}</loc></sitemap>`).join("")}</sitemapindex>`;
  const from = (files: Record<string, string>) => readSitemap({ url: "https://a.test", sitemapUrl: null }, async (url) => files[url] ?? null);

  it("splits an index into its posts and its pages", async () => {
    const result = await from({
      "https://a.test/sitemap.xml": index("https://a.test/post-sitemap.xml", "https://a.test/page-sitemap.xml", "https://a.test/author-sitemap.xml"),
      "https://a.test/post-sitemap.xml": urls("https://a.test/whitening-tips"),
      "https://a.test/page-sitemap.xml": urls("https://a.test/", "https://a.test/contact"),
    });
    expect(result.blog.map((entry) => entry.url)).toEqual(["https://a.test/whitening-tips"]);
    expect(result).toMatchObject({ pages: ["https://a.test/", "https://a.test/contact"], complete: true });
  });

  it("is not whole when cut off, when a part is missing, or when there is none", async () => {
    expect((await from({ "https://a.test/sitemap.xml": urls("https://a.test/x").replace("</urlset>", "") })).complete).toBe(false);
    expect((await from({ "https://a.test/sitemap.xml": index("https://a.test/page-sitemap.xml") })).complete).toBe(false);
    expect(await from({})).toEqual({ blog: [], pages: [], complete: false });
  });
});
