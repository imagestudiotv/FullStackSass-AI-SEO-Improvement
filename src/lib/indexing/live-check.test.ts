import { EventEmitter } from "node:events";
import type http from "node:http";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { adminAuditLog, articleIndexing, articles, creditSettings, notifications, sitePosts, websites } from "@/lib/db/schema";
import type { RequestFn, ResolvedAddress } from "@/lib/net/safe-fetch";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * "Is it live?" (client, 2026-12-08: "SpeedyIndex shows nothing"): articles
 * published by hand - a WordPress draft published in WordPress, an article
 * copied onto a site that is not connected - are found, confirmed by their
 * own page, recorded as live, sent to Google and announced once. Plus the
 * customer's "Paste the link" and the administrators' "Index with
 * SpeedyIndex" switch for Free websites.
 *
 * The web is simulated (fakeWeb) except in the SSRF test, which goes through
 * the real network layer with DNS and sockets simulated. SpeedyIndex is mocked.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const api = vi.hoisted(() => ({ create: vi.fn(), statuses: vi.fn(), report: vi.fn() }));
vi.mock("@/lib/indexing/speedyindex", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createIndexTask: api.create,
  readTaskStatuses: api.statuses,
  readTaskReport: api.report,
}));
// The page fetch the paste-the-link action uses: the simulated web while a test sets one, else the real one.
const web = vi.hoisted(() => ({ current: null as null | ((...args: unknown[]) => Promise<unknown>) }));
vi.mock("@/lib/articles/link-verify", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/articles/link-verify")>();
  return { ...original, fetchWithinScope: (...args: unknown[]) => (web.current ? web.current(...args) : (original.fetchWithinScope as (...a: unknown[]) => Promise<unknown>)(...args)) };
});
const editor = vi.hoisted(() => ({ access: "owner" as "owner" | "viewer", site: null as unknown }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async () => (editor.access === "viewer" ? { ok: false, error: "You have view-only access to this website." } : { ok: true, context: { site: editor.site } })),
}));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin: vi.fn(async () => ({ email: "ops@repget.test" })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { setIndexWithSpeedyIndex } from "@/lib/admin/indexing-override";

import {
  checkSite,
  checkSites,
  confirmLive,
  isPreviewUrl,
  orderChildren,
  pageIsArticle,
  pendingLiveChecks,
  readPage,
  robotsSitemaps,
  slugFromTitle,
  slugMatches,
  titleMatches,
  type LiveCheckDeps,
} from "./live-check";
import { confirmPublishedLink } from "./live-link-actions";
import { announceIndexed, checkSubmitted, queueNewlyLive, submitQueued } from "./run";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const DAY = 24 * 3_600_000;
let tasks = 0;
beforeEach(async () => {
  await test.client.exec(
    "delete from article_indexing; delete from articles; delete from notifications; delete from usage_events; delete from site_posts; delete from credit_settings; delete from admin_audit_log;",
  );
  tasks = 0;
  web.current = null;
  editor.access = "owner";
  api.create.mockReset().mockImplementation(async () => `task-${++tasks}`);
  api.statuses.mockReset().mockResolvedValue([]);
  api.report.mockReset().mockResolvedValue({ indexed: [], unindexed: [] });
});

/* ------------------------------------------------------------------------ */
/* A simulated web                                                          */
/* ------------------------------------------------------------------------ */

type FakePage = { status?: number; body?: string; type?: string; robotsTag?: string; location?: string };

/** Answers like fetchWithinScope: never leaves the site, follows the site's own redirects. */
function fakeWeb(pages: Record<string, FakePage>) {
  const calls: string[] = [];
  const fetch = async (url: string, scope: SiteScope, options: { readBody: (type: string) => boolean }) => {
    let current = url;
    for (let hop = 0; hop < 5; hop++) {
      if (!inScope(current, scope)) return { ok: false, status: "rejected", reason: "redirects off the website" };
      calls.push(current);
      const page = pages[current];
      if (!page) return { ok: false, status: "missing", reason: "404", httpStatus: 404 };
      if (page.location) {
        current = new URL(page.location, current).toString();
        continue;
      }
      const status = page.status ?? 200;
      if (status === 404 || status === 410) return { ok: false, status: "missing", reason: String(status), httpStatus: status };
      if (status >= 400) return { ok: false, status: "unavailable", reason: String(status), httpStatus: status };
      const type = page.type ?? "text/html; charset=utf-8";
      return { ok: true, status, finalUrl: current, contentType: type, body: options.readBody(type) ? (page.body ?? "") : null, robotsTag: page.robotsTag ?? null };
    }
    return { ok: false, status: "unavailable", reason: "too many redirects" };
  };
  return { fetch: fetch as unknown as LiveCheckDeps["fetch"], calls };
}

const articleHtml = (title: string, headings: string[] = [], extra = "") =>
  `<html><head><title>${title} | Shop</title>${extra}</head><body><h1>${title}</h1>${headings.map((h) => `<h2>${h}</h2><p>Text.</p>`).join("")}<p>Powered by RepGet</p></body></html>`;

const sitemap = (urls: string[]) => `<?xml version="1.0"?><urlset>${urls.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>`;
const sitemapIndex = (children: { loc: string; lastmod?: string }[]) =>
  `<?xml version="1.0"?><sitemapindex>${children.map((c) => `<sitemap><loc>${c.loc}</loc>${c.lastmod ? `<lastmod>${c.lastmod}</lastmod>` : ""}</sitemap>`).join("")}</sitemapindex>`;

/* ------------------------------------------------------------------------ */
/* Fixtures                                                                 */
/* ------------------------------------------------------------------------ */

let siteNo = 0;
/** A website at https://shop-N.test (no plan with `plan: null`), as the action sees it. */
async function site(plan: "active" | null = "active") {
  const seeded = await seedWebsite(test, { status: plan });
  const domain = `shop-${++siteNo}.test`;
  const [row] = await test.db.update(websites).set({ url: `https://${domain}`, domain }).where(eq(websites.id, seeded.websiteId)).returning();
  return { ...seeded, site: row, origin: `https://${domain}`, scope: siteScope({ url: row.url, domain }) };
}

async function article(websiteId: string, over: Partial<typeof articles.$inferInsert> = {}) {
  const [row] = await test.db
    .insert(articles)
    .values({
      websiteId,
      title: "Wedding photography prices in Rome",
      slug: "wedding-photography-prices-in-rome",
      status: "draft",
      bodyHtml: "<h2>What a wedding photographer costs</h2><p>a</p><h2>Packages and extras</h2><p>b</p><h2>How to book</h2><p>c</p>",
      ...over,
    })
    .returning();
  return row;
}

const HEADINGS = ["What a wedding photographer costs", "Packages and extras", "How to book"];

/* ------------------------------------------------------------------------ */
/* Matching                                                                 */
/* ------------------------------------------------------------------------ */

describe("matching an address and a page to an article", () => {
  it("slugs: exact, WordPress's -2, a slug shortened by an SEO plugin; never a different article", () => {
    const wanted = ["wedding-photography-prices-in-rome"];
    expect(slugMatches("wedding-photography-prices-in-rome", wanted)).toBe("exact");
    expect(slugMatches("wedding-photography-prices-in-rome-2", wanted)).toBe("exact");
    expect(slugMatches("wedding-photography-prices-rome", wanted)).toBe("near");
    expect(slugMatches("wedding-photography-tips-rome", wanted)).toBeNull();
    expect(slugMatches("wedding-photography-prices-in-milan", wanted)).toBeNull();
    expect(slugMatches("prices", wanted)).toBeNull();
    expect(slugMatches(null, wanted)).toBeNull();
    expect(slugFromTitle("Fotografía de bodas: ¿cuánto cuesta?")).toBe("fotografia-de-bodas-cuanto-cuesta");
  });

  it("titles: the same, inside a longer one, or one word edited; short titles only exactly", () => {
    const title = "Wedding photography prices in Rome";
    expect(titleMatches(title, "Wedding Photography Prices in Rome")).toBe(true);
    expect(titleMatches(title, "Wedding photography prices in Rome | Studio Shop")).toBe(true);
    expect(titleMatches("Wedding photography prices in Rome for 2027", "Wedding photography prices in Rome for 2026")).toBe(true);
    expect(titleMatches(title, "Wedding photography tips for couples")).toBe(false);
    expect(titleMatches("Our prices", "Our prices and packages for every wedding")).toBe(false);
    expect(titleMatches(title, null)).toBe(false);
  });

  it("a page is the article by its title, or by most of its headings; not by a few common words", () => {
    const article = { title: "Wedding photography prices in Rome", headings: HEADINGS };
    expect(pageIsArticle(article, readPage(articleHtml("Wedding photography prices in Rome")))).toBe(true);
    // Title rewritten by hand, the article's sections kept.
    expect(pageIsArticle(article, readPage(articleHtml("What we charge for your big day", HEADINGS)))).toBe(true);
    expect(pageIsArticle(article, readPage(articleHtml("What we charge for your big day", ["How to book"])))).toBe(false);
  });

  it("previews, drafts and noindex pages are never live", () => {
    expect(isPreviewUrl("https://shop.test/?p=12&preview=true")).toBe(true);
    expect(isPreviewUrl("https://shop.test/wp-admin/post.php?post=12&action=edit")).toBe(true);
    expect(isPreviewUrl("https://shop.test/p/3f1c2a9e-1111-2222-3333-444455556666/")).toBe(true);
    expect(isPreviewUrl("https://shop.test/?p=12")).toBe(false);
    expect(isPreviewUrl("https://shop.test/blog/wedding-prices/")).toBe(false);
    expect(readPage(articleHtml("T", [], '<meta name="robots" content="noindex, follow">')).noindex).toBe(true);
    expect(readPage(articleHtml("T"), "noindex").noindex).toBe(true);
    expect(readPage(articleHtml("T", [], '<meta name="robots" content="index, follow">')).noindex).toBe(false);
  });

  it("sitemaps: robots.txt lines, and post sitemaps read first", () => {
    expect(robotsSitemaps("User-agent: *\nDisallow: /wp-admin/\nSitemap: https://shop.test/sitemap_index.xml\nsitemap:https://shop.test/news.xml")).toEqual([
      "https://shop.test/sitemap_index.xml",
      "https://shop.test/news.xml",
    ]);
    expect(
      orderChildren([
        { loc: "https://shop.test/page-sitemap.xml", lastmod: "2026-12-07" },
        { loc: "https://shop.test/post-sitemap.xml", lastmod: "2026-11-01" },
        { loc: "https://shop.test/post-sitemap2.xml", lastmod: "2026-12-01" },
        { loc: "https://shop.test/product-sitemap.xml", lastmod: null },
      ]),
    ).toEqual(["https://shop.test/post-sitemap2.xml", "https://shop.test/post-sitemap.xml", "https://shop.test/page-sitemap.xml", "https://shop.test/product-sitemap.xml"]);
  });
});

describe("confirming an address", () => {
  const scope = siteScope({ url: "https://shop.test", domain: "shop.test" });
  const article = { title: "Wedding photography prices in Rome", headings: HEADINGS };

  it("a published page on the site (or its www twin), at its canonical address without tracking", async () => {
    const net = fakeWeb({
      "https://www.shop.test/?p=12": { location: "/blog/wedding-prices/" },
      "https://www.shop.test/blog/wedding-prices/": {
        body: articleHtml("Wedding photography prices in Rome", [], '<link rel="canonical" href="https://shop.test/blog/wedding-prices/?utm_source=x">'),
      },
    });
    expect(await confirmLive("https://www.shop.test/?p=12", scope, article, { fetch: net.fetch })).toEqual({ status: "live", url: "https://shop.test/blog/wedding-prices/" });
  });

  it("refuses another site, a preview and the home page without fetching anything", async () => {
    const net = fakeWeb({});
    expect(await confirmLive("https://other.test/blog/wedding-prices/", scope, article, { fetch: net.fetch })).toEqual({ status: "other_site" });
    expect(await confirmLive("https://blog.shop.test/wedding-prices/", scope, article, { fetch: net.fetch })).toEqual({ status: "other_site" });
    expect(await confirmLive("https://shop.test/?p=12&preview=true", scope, article, { fetch: net.fetch })).toEqual({ status: "preview" });
    expect(await confirmLive("https://shop.test/", scope, article, { fetch: net.fetch })).toEqual({ status: "preview" });
    expect(net.calls).toEqual([]);
  });

  it("says why a page is not the live article: missing, noindex, another page, a redirect home or off the site", async () => {
    const net = fakeWeb({
      "https://shop.test/noindex/": { body: articleHtml("Wedding photography prices in Rome", [], '<meta name="robots" content="noindex">') },
      "https://shop.test/other/": { body: articleHtml("Ten tips for engagement photos") },
      "https://shop.test/gone/": { location: "/" },
      "https://shop.test/": { body: "<h1>Home</h1>" },
      "https://shop.test/away/": { location: "https://evil.test/" },
      "https://shop.test/pdf/": { type: "application/pdf", body: "%PDF" },
    });
    const check = (url: string) => confirmLive(url, scope, article, { fetch: net.fetch });
    expect(await check("https://shop.test/draft/")).toEqual({ status: "missing" });
    expect(await check("https://shop.test/noindex/")).toEqual({ status: "noindex" });
    expect(await check("https://shop.test/other/")).toEqual({ status: "mismatch" });
    expect(await check("https://shop.test/gone/")).toEqual({ status: "preview" });
    expect(await check("https://shop.test/away/")).toEqual({ status: "refused" });
    expect(await check("https://shop.test/pdf/")).toEqual({ status: "not_article" });
  });

  it("never connects to a private address, through the real network layer", async () => {
    const connected: string[] = [];
    const request: RequestFn = (url, options) => {
      const req = new EventEmitter() as http.ClientRequest & EventEmitter;
      Object.assign(req, {
        setTimeout: () => req,
        destroy: (error?: Error) => {
          if (error) req.emit("error", error);
          return req;
        },
        end: () => {
          options.lookup(url.hostname, { all: true }, ((error: Error | null, addresses: ResolvedAddress[]) => {
            if (error) return req.emit("error", error);
            connected.push(addresses[0].address);
            req.emit("error", new Error("ECONNREFUSED"));
          }) as never);
          return req;
        },
      });
      return req;
    };
    for (const address of ["127.0.0.1", "10.0.0.5", "169.254.169.254"]) {
      const verdict = await confirmLive("https://shop.test/blog/wedding-prices/", scope, article, {
        net: { resolve: async () => [{ address, family: 4 }], request },
      });
      expect(verdict).toEqual({ status: "refused" });
    }
    expect(connected).toEqual([]);
  });
});

/* ------------------------------------------------------------------------ */
/* The daily check                                                          */
/* ------------------------------------------------------------------------ */

describe("the daily check", () => {
  it("lists delivered articles of the last 60 days not known to be live", async () => {
    const { websiteId } = await site();
    const draft = await article(websiteId);
    await article(websiteId, { firstLiveAt: new Date(), publishedUrl: "https://shop.test/x/", status: "published" });
    await article(websiteId, { createdAt: new Date(Date.now() - 61 * DAY) });
    await article(websiteId, { status: "generating" });
    await article(websiteId, { status: "failed" });
    await article(websiteId, { bodyHtml: null });

    const sites = await pendingLiveChecks();
    expect(sites).toHaveLength(1);
    expect(sites[0].articles.map((a) => a.id)).toEqual([draft.id]);
  });

  it("a WordPress draft the owner published by hand: found at its /?p= address, recorded, queued for Google", async () => {
    const { websiteId, origin } = await site();
    const draft = await article(websiteId, { publishedUrl: `${origin}/?p=12&preview=true` });
    const net = fakeWeb({
      [`${origin}/?p=12`]: { location: "/wedding-photography-prices-in-rome/" },
      [`${origin}/wedding-photography-prices-in-rome/`]: { body: articleHtml("Wedding photography prices in Rome") },
    });

    const [listed] = await pendingLiveChecks();
    expect(await checkSites([listed], { fetch: net.fetch })).toMatchObject({ sites: 1, found: 1 });
    // No sitemap was needed.
    expect(net.calls).toEqual([`${origin}/?p=12`, `${origin}/wedding-photography-prices-in-rome/`]);

    const [row] = await test.db.select().from(articles).where(eq(articles.id, draft.id));
    expect(row).toMatchObject({ publishedUrl: `${origin}/wedding-photography-prices-in-rome/`, firstLiveAt: expect.any(Date), status: "draft" });
    expect(await queueNewlyLive()).toBe(1);
    expect(await test.db.select().from(articleIndexing)).toEqual([expect.objectContaining({ articleId: draft.id, url: row.publishedUrl, status: "queued" })]);
    // Found once: the next day's check has nothing left to look for.
    expect(await pendingLiveChecks()).toEqual([]);
  });

  it("a site that is not connected: found through robots.txt and its post sitemap, confirmed by the page", async () => {
    const { websiteId, origin } = await site();
    const copied = await article(websiteId, { slug: null });
    const net = fakeWeb({
      [`${origin}/robots.txt`]: { type: "text/plain", body: `User-agent: *\nSitemap: ${origin}/sitemap_index.xml` },
      [`${origin}/sitemap_index.xml`]: {
        type: "application/xml",
        body: sitemapIndex([{ loc: `${origin}/page-sitemap.xml`, lastmod: "2026-12-07" }, { loc: `${origin}/post-sitemap.xml`, lastmod: "2026-12-01" }]),
      },
      [`${origin}/post-sitemap.xml`]: {
        type: "application/xml",
        body: sitemap([`${origin}/blog/engagement-photo-tips/`, `${origin}/blog/wedding-photography-prices-in-rome/`]),
      },
      [`${origin}/blog/wedding-photography-prices-in-rome/`]: { body: articleHtml("Wedding photography prices in Rome") },
    });

    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch });
    expect(outcome.found).toEqual([{ articleId: copied.id, url: `${origin}/blog/wedding-photography-prices-in-rome/`, via: "sitemap" }]);
    // The post sitemap was enough: the page sitemap and the other article were never fetched.
    expect(net.calls).not.toContain(`${origin}/page-sitemap.xml`);
    expect(net.calls).not.toContain(`${origin}/blog/engagement-photo-tips/`);
  });

  it("no false match: a similar address whose page is another article is not recorded", async () => {
    const { websiteId, origin } = await site();
    const draft = await article(websiteId);
    const net = fakeWeb({
      [`${origin}/sitemap.xml`]: {
        type: "application/xml",
        body: sitemap([`${origin}/wedding-photography-tips-rome/`, `${origin}/wedding-photography-prices-rome/`, `${origin}/rome/`]),
      },
      [`${origin}/wedding-photography-prices-rome/`]: { body: articleHtml("Wedding photography prices in Milan and Turin") },
    });

    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch });
    expect(outcome.found).toEqual([]);
    // Only the near slug was worth one request; the unrelated ones none.
    expect(net.calls.filter((url) => !url.endsWith(".xml") && !url.endsWith(".txt"))).toEqual([`${origin}/wedding-photography-prices-rome/`]);
    const [row] = await test.db.select().from(articles).where(eq(articles.id, draft.id));
    expect(row.firstLiveAt).toBeNull();
  });

  it("a Free site that copied the article under a new title (new slug): found among the sitemap's newest pages by its headings", async () => {
    // The alexamedia.solutions case (client, 2026-12-08), on a made-up domain: not connected, own blog, "Powered by RepGet" credit.
    const { websiteId, origin } = await site(null);
    const copied = await article(websiteId);
    const today = new Date().toISOString();
    const net = fakeWeb({
      [`${origin}/sitemap_index.xml`]: { type: "application/xml", body: sitemapIndex([{ loc: `${origin}/post-sitemap.xml`, lastmod: today }]) },
      [`${origin}/post-sitemap.xml`]: {
        type: "application/xml",
        body: `<?xml version="1.0"?><urlset>
          <url><loc>${origin}/old-news/</loc><lastmod>2025-01-01T00:00:00Z</lastmod></url>
          <url><loc>${origin}/category/blog/</loc><lastmod>${today}</lastmod></url>
          <url><loc>${origin}/team-day-out/</loc><lastmod>${new Date(Date.now() - 3_600_000).toISOString()}</lastmod></url>
          <url><loc>${origin}/what-we-charge-for-your-big-day/</loc><lastmod>${today}</lastmod></url>
        </urlset>`,
      },
      [`${origin}/team-day-out/`]: { body: articleHtml("Our team day out") },
      [`${origin}/what-we-charge-for-your-big-day/`]: { body: articleHtml("What we charge for your big day", HEADINGS) },
    });

    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch });
    expect(outcome.found).toEqual([{ articleId: copied.id, url: `${origin}/what-we-charge-for-your-big-day/`, via: "sitemap" }]);
    // Old pages and archives are never fetched.
    expect(net.calls).not.toContain(`${origin}/old-news/`);
    expect(net.calls).not.toContain(`${origin}/category/blog/`);
  });

  it("uses the site's own post list (site_posts) before any sitemap", async () => {
    const { websiteId, origin } = await site();
    const draft = await article(websiteId, { slug: "something-else" });
    await test.db.insert(sitePosts).values({ websiteId, postType: "posts", remoteId: 7, title: "Wedding Photography Prices in Rome", url: `${origin}/editorial/post/prices/` });
    const net = fakeWeb({ [`${origin}/editorial/post/prices/`]: { body: articleHtml("Wedding photography prices in Rome") } });

    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch });
    expect(outcome.found).toEqual([{ articleId: draft.id, url: `${origin}/editorial/post/prices/`, via: "site_posts" }]);
    expect(net.calls).toEqual([`${origin}/editorial/post/prices/`]);
  });
});

/* ------------------------------------------------------------------------ */
/* Paste the link                                                           */
/* ------------------------------------------------------------------------ */

describe("Published it yourself? Paste the link", () => {
  it("accepts the article's public page on the website, www or not, scheme or not", async () => {
    const { websiteId, site: row, origin } = await site(null);
    editor.site = row;
    const draft = await article(websiteId);
    const net = fakeWeb({ [`https://www.${origin.slice(8)}/blog/prices/`]: { body: articleHtml("Wedding photography prices in Rome") } });
    web.current = net.fetch as never;

    const result = await confirmPublishedLink(websiteId, draft.id, `www.${origin.slice(8)}/blog/prices/?utm_source=newsletter`);
    // A Free website: live, but not sent to Google unless an administrator switches it on.
    expect(result).toEqual({ ok: true, data: { url: `https://www.${origin.slice(8)}/blog/prices/`, sendsToGoogle: false } });
    const [stored] = await test.db.select().from(articles).where(eq(articles.id, draft.id));
    expect(stored).toMatchObject({ publishedUrl: `https://www.${origin.slice(8)}/blog/prices/`, firstLiveAt: expect.any(Date) });

    expect(await confirmPublishedLink(websiteId, draft.id, `${origin}/blog/prices/`)).toEqual({ ok: false, error: "already_live" });
  });

  it("refuses another website, a preview, nonsense, a page that is not the article; a viewer may not", async () => {
    const { websiteId, site: row, origin } = await site();
    editor.site = row;
    const draft = await article(websiteId);
    const net = fakeWeb({ [`${origin}/other/`]: { body: articleHtml("Ten tips for engagement photos") } });
    web.current = net.fetch as never;

    expect(await confirmPublishedLink(websiteId, draft.id, "https://competitor.test/blog/prices/")).toEqual({ ok: false, error: "other_site" });
    expect(await confirmPublishedLink(websiteId, draft.id, `${origin}/?p=4&preview=true`)).toEqual({ ok: false, error: "preview" });
    expect(await confirmPublishedLink(websiteId, draft.id, "not a link")).toEqual({ ok: false, error: "invalid" });
    expect(await confirmPublishedLink(websiteId, draft.id, "javascript:alert(1)")).toEqual({ ok: false, error: "invalid" });
    expect(await confirmPublishedLink(websiteId, draft.id, `${origin}/missing/`)).toEqual({ ok: false, error: "missing" });
    expect(await confirmPublishedLink(websiteId, draft.id, `${origin}/other/`)).toEqual({ ok: false, error: "mismatch" });
    // Only the two pages on the site were fetched.
    expect(net.calls).toEqual([`${origin}/missing/`, `${origin}/other/`]);

    editor.access = "viewer";
    expect(await confirmPublishedLink(websiteId, draft.id, `${origin}/other/`)).toEqual({ ok: false, error: "forbidden" });
    const [stored] = await test.db.select().from(articles).where(eq(articles.id, draft.id));
    expect(stored.firstLiveAt).toBeNull();
  });

  it("an article of another website is not found", async () => {
    const mine = await site();
    const theirs = await site();
    editor.site = mine.site;
    const foreign = await article(theirs.websiteId);
    expect(await confirmPublishedLink(mine.websiteId, foreign.id, `${mine.origin}/blog/prices/`)).toEqual({ ok: false, error: "not_found" });
  });
});

/* ------------------------------------------------------------------------ */
/* Index with SpeedyIndex, and the whole way to the notification            */
/* ------------------------------------------------------------------------ */

describe("Index with SpeedyIndex (Free websites)", () => {
  async function liveArticle(websiteId: string, origin: string) {
    return article(websiteId, { publishedUrl: `${origin}/prices/`, firstLiveAt: new Date(Date.now() - 3_600_000) });
  }

  it("a Free website is skipped until an administrator switches it on; then its skipped articles are sent", async () => {
    const { websiteId, origin } = await site(null);
    await liveArticle(websiteId, origin);
    await queueNewlyLive();
    expect(await submitQueued()).toMatchObject({ sent: 0, skipped: 1 });

    expect(await setIndexWithSpeedyIndex(websiteId, true)).toEqual({ ok: true, data: { on: true, requeued: 1 } });
    expect(await submitQueued()).toMatchObject({ sent: 1, skipped: 0 });
    expect(api.create).toHaveBeenCalledWith([`${origin}/prices/`], expect.any(String));

    const [log] = await test.db.select().from(adminAuditLog);
    expect(log).toMatchObject({ actorEmail: "ops@repget.test", action: "website.speedyindex_override_changed", targetId: websiteId });
    expect(log.summary).toContain("off -> on (1 skipped article queued again)");

    // Off again: a new article of the website is skipped once more.
    expect(await setIndexWithSpeedyIndex(websiteId, false)).toMatchObject({ ok: true, data: { on: false } });
    await test.db.insert(articles).values({ websiteId, title: "Second", status: "published", publishedUrl: `${origin}/second/`, firstLiveAt: new Date() });
    await queueNewlyLive();
    expect(await submitQueued()).toMatchObject({ sent: 0, skipped: 1 });
    const [setting] = await test.db.select().from(creditSettings);
    expect(setting).toMatchObject({ value: 0, updatedBy: "ops@repget.test" });
  });

  it("refuses a website that does not exist", async () => {
    expect(await setIndexWithSpeedyIndex("00000000-0000-4000-8000-000000000000", true)).toEqual({ ok: false, error: "This website no longer exists." });
  });

  it("end to end: found live by the daily check -> sent -> indexed -> the customer is told once", async () => {
    const { orgId, websiteId, origin } = await site(null);
    await setIndexWithSpeedyIndex(websiteId, true);
    const draft = await article(websiteId);
    const net = fakeWeb({
      [`${origin}/sitemap.xml`]: { type: "application/xml", body: sitemap([`${origin}/wedding-photography-prices-in-rome/`]) },
      [`${origin}/wedding-photography-prices-in-rome/`]: { body: articleHtml("Wedding photography prices in Rome") },
    });
    expect(await checkSites(await pendingLiveChecks(), { fetch: net.fetch })).toMatchObject({ found: 1 });

    expect(await queueNewlyLive()).toBe(1);
    expect(await submitQueued()).toMatchObject({ sent: 1, taskId: "task-1" });
    api.statuses.mockResolvedValue([{ id: "task-1", size: 1, processed: 1, indexed: 1, completed: true }]);
    api.report.mockResolvedValue({ indexed: [`${origin}/wedding-photography-prices-in-rome`], unindexed: [] });

    for (let run = 0; run < 2; run++) {
      const checked = await checkSubmitted();
      for (const indexed of checked.indexed) await announceIndexed(indexed);
    }
    const notes = await test.db.select().from(notifications).where(eq(notifications.organizationId, orgId));
    expect(notes).toEqual([
      expect.objectContaining({ type: "article.indexed", title: 'Google indexed "Wedding photography prices in Rome"', href: `/websites/${websiteId}/articles/${draft.id}` }),
    ]);
    const [row] = await test.db.select({ status: articleIndexing.status }).from(articleIndexing);
    expect(row.status).toBe("indexed");
    // Nothing is looked for again.
    expect(await pendingLiveChecks()).toEqual([]);
  });
});
