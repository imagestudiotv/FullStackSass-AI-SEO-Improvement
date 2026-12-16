import { EventEmitter } from "node:events";
import type http from "node:http";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { liveOnSiteSql, shownStatusSql } from "@/lib/articles/review";
import {
  adminAuditLog,
  articleIndexing,
  articles,
  creditSettings,
  integrations,
  notifications,
  pipelineEvents,
  publicationDispatches,
  publishLogs,
  sitePosts,
  websites,
} from "@/lib/db/schema";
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
  dailyShare,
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

    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch }, undefined, { discover: false });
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
/* Delivered WordPress drafts (client, 16 Dec 2026: "our system don't mark  */
/* as published")                                                           */
/* ------------------------------------------------------------------------ */

/** The article was delivered as this WordPress post, stored as a draft. */
async function delivered(articleId: string, websiteId: string, remoteId: string, remoteUrl: string, createdAt = new Date(Date.now() - DAY)) {
  const [dispatch] = await test.db
    .insert(publicationDispatches)
    .values({
      articleId,
      websiteId,
      channel: "plugin",
      trigger: "plugin",
      revisionHash: "h",
      requestedStatus: "draft",
      status: "sent",
      remoteId,
      remoteUrl,
      remoteStatus: "draft",
      claimedAt: createdAt,
      completedAt: createdAt,
    })
    .returning();
  await test.db.insert(publishLogs).values({ articleId, status: "published", remoteId, remoteUrl, remoteStatus: "draft", dispatchId: dispatch.id, createdAt });
}

/** A WordPress single post's own page: its body class names the post. */
const wpPost = (id: string, title: string, extra = "") =>
  `<html><head><title>${title}</title><link rel="shortlink" href="/?p=${id}">${extra}</head><body class="wp-singular story-template single single-story postid-${id}"><h1>${title}</h1><p>Text.</p></body></html>`;

describe("delivered as a WordPress draft: the three states an address can be in", () => {
  it("(a) live but still status draft: shown as published, and not looked for again", async () => {
    const { websiteId, origin } = await site();
    const live = await article(websiteId, { publishedUrl: `${origin}/prices/`, firstLiveAt: new Date() });
    await delivered(live.id, websiteId, "31", `${origin}/prices/`);
    const [row] = await test.db.select({ live: liveOnSiteSql, shown: shownStatusSql, status: articles.status }).from(articles);
    expect(row).toEqual({ live: true, shown: "published", status: "draft" });
    expect(await pendingLiveChecks()).toEqual([]);
  });

  it("(b) an address that answers 404 is not published: the address alone never says so", async () => {
    const { websiteId, origin } = await site();
    const waiting = await article(websiteId, { publishedUrl: `${origin}/stories/prices/` });
    await delivered(waiting.id, websiteId, "32", `${origin}/stories/prices/`);
    const net = fakeWeb({});
    expect(await checkSites(await pendingLiveChecks(), { fetch: net.fetch })).toMatchObject({ found: 0 });
    // WordPress is also asked for the post by its id, in case its address changed.
    expect(net.calls.slice(0, 2)).toEqual([`${origin}/stories/prices/`, `${origin}/?p=32`]);
    const [row] = await test.db.select({ live: liveOnSiteSql, shown: shownStatusSql, at: articles.firstLiveAt }).from(articles);
    expect(row).toEqual({ live: false, shown: "draft", at: null });
  });

  it("(c) published since the last check, title and headings rewritten: that post at its address is proof by itself", async () => {
    const { websiteId, origin } = await site();
    const draft = await article(websiteId, { publishedUrl: `${origin}/stories/prices/` });
    await delivered(draft.id, websiteId, "33", `${origin}/stories/prices/`);
    const listed = await pendingLiveChecks();
    expect(await checkSites(listed, { fetch: fakeWeb({}).fetch })).toMatchObject({ found: 0 });

    const net = fakeWeb({ [`${origin}/stories/prices/`]: { body: wpPost("33", "What we charge for your big day") } });
    expect(await checkSites(listed, { fetch: net.fetch })).toMatchObject({ found: 1 });
    expect(net.calls).toEqual([`${origin}/stories/prices/`]);
    const [row] = await test.db.select({ live: liveOnSiteSql, url: articles.publishedUrl }).from(articles);
    expect(row).toEqual({ live: true, url: `${origin}/stories/prices/` });
  });

  it("an address changed by hand: found by asking WordPress for the post", async () => {
    const { websiteId, origin } = await site();
    const draft = await article(websiteId, { publishedUrl: `${origin}/old-address/` });
    await delivered(draft.id, websiteId, "34", `${origin}/old-address/`);
    const net = fakeWeb({
      [`${origin}/?p=34`]: { location: "/stories/new-address/" },
      // No post id on the page (a theme without body classes), but it calls itself an article.
      [`${origin}/stories/new-address/`]: { body: articleHtml("A new title", [], '<meta property="og:type" content="article">') },
    });
    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch });
    expect(outcome.found).toEqual([{ articleId: draft.id, url: `${origin}/stories/new-address/`, via: "published_url" }]);
  });

  it("the post id proves nothing on another post, a list, a noindex page, the home page or behind a password", async () => {
    const scope = siteScope({ url: "https://shop.test", domain: "shop.test" });
    const facts = { title: "Wedding photography prices in Rome", headings: HEADINGS, postId: "40" };
    const net = fakeWeb({
      "https://shop.test/other/": { body: wpPost("41", "Another story") },
      "https://shop.test/list/": { body: wpPost("40", "Journal").replace("wp-singular story-template single single-story postid-40", "blog") },
      "https://shop.test/hidden/": { body: wpPost("40", "Renamed", '<meta name="robots" content="noindex">') },
      "https://shop.test/locked/": { body: wpPost("40", "Protected: Renamed").replace("<p>Text.</p>", '<form class="post-password-form"><input type="password"></form>') },
      "https://shop.test/?p=40": { location: "/" },
      "https://shop.test/": { body: wpPost("40", "Home") },
      "https://shop.test/mine/": { body: wpPost("40", "Renamed") },
    });
    const check = (url: string) => confirmLive(url, scope, facts, { fetch: net.fetch });
    expect(await check("https://shop.test/other/")).toEqual({ status: "mismatch" });
    expect(await check("https://shop.test/list/")).toEqual({ status: "not_article" });
    expect(await check("https://shop.test/hidden/")).toEqual({ status: "noindex" });
    expect(await check("https://shop.test/locked/")).toEqual({ status: "mismatch" });
    expect(await check("https://shop.test/?p=40")).toEqual({ status: "preview" });
    expect(await check("https://shop.test/mine/")).toEqual({ status: "live", url: "https://shop.test/mine/" });
    // Asked by id and sent on to a page that does not call itself an article: not taken.
    const soft = fakeWeb({ "https://shop.test/?p=40": { location: "/sorry/" }, "https://shop.test/sorry/": { body: articleHtml("Sorry") } });
    expect(await confirmLive("https://shop.test/?p=40", scope, facts, { fetch: soft.fetch })).toEqual({ status: "mismatch" });
  });

  it("the site's own post list: matched by its exact address first, under any content type and title", async () => {
    const { websiteId, origin } = await site();
    // Twenty delivered drafts, all newer than the one that was published.
    for (let i = 0; i < 20; i++) {
      const other = await article(websiteId, { title: `Draft number ${i} about something`, slug: `draft-${i}`, publishedUrl: `${origin}/stories/draft-${i}/` });
      await delivered(other.id, websiteId, String(100 + i), `${origin}/stories/draft-${i}/`);
    }
    const old = await article(websiteId, { title: "The oldest one", slug: "oldest", publishedUrl: `${origin}/stories/oldest/`, createdAt: new Date(Date.now() - 50 * DAY) });
    await delivered(old.id, websiteId, "99", `${origin}/stories/oldest/`);
    await test.db.insert(sitePosts).values({ websiteId, postType: "custom_post", remoteId: 99, title: "Renamed by its owner", url: `${origin}/stories/oldest` });
    const net = fakeWeb({ [`${origin}/stories/oldest/`]: { body: wpPost("99", "Renamed by its owner") } });
    const outcome = await checkSite((await pendingLiveChecks())[0], { fetch: net.fetch }, undefined, { discover: false });
    expect(outcome.found).toEqual([{ articleId: old.id, url: `${origin}/stories/oldest/`, via: "published_url" }]);
    expect(net.calls[0]).toBe(`${origin}/stories/oldest/`);
  });

  it("the post id is RepGet's latest delivery's, and only WordPress's", async () => {
    const { websiteId, origin } = await site();
    const wp = await article(websiteId, { publishedUrl: `${origin}/a/` });
    await delivered(wp.id, websiteId, "51", `${origin}/a/`, new Date(Date.now() - 3 * DAY));
    await delivered(wp.id, websiteId, "52", `${origin}/a/`);
    const other = await article(websiteId, { publishedUrl: `${origin}/b/`, title: "Another one" });
    const [shopify] = await test.db.insert(integrations).values({ websiteId, kind: "shopify", status: "connected" }).returning();
    await test.db.insert(publishLogs).values({ articleId: other.id, integrationId: shopify.id, status: "published", remoteId: "777", remoteUrl: `${origin}/b/` });
    const [listed] = await pendingLiveChecks();
    expect(Object.fromEntries(listed.articles.map((a) => [a.id, a.postId]))).toEqual({ [wp.id]: "52", [other.id]: null });
  });
});

describe("whose turn it is, and for how long an article is looked for", () => {
  it("every stored address gets its turn within a few days, the newest every day", () => {
    const list = Array.from({ length: 30 }, (_, i) => i);
    const seen = new Set<number>();
    for (let day = 0; day < 4; day++) {
      const share = dailyShare(list, 12, new Date(Date.UTC(2026, 11, 16 + day, 6)));
      expect(share).toHaveLength(12);
      expect(new Set(share).size).toBe(12);
      expect(share.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
      share.forEach((i) => seen.add(i));
    }
    expect(seen.size).toBe(30);
    expect(dailyShare([1, 2], 12, new Date())).toEqual([1, 2]);
  });

  it("counts from the team's approval, and keeps looking for a delivered draft for a year", async () => {
    const { websiteId, origin } = await site();
    const approvedLate = await article(websiteId, { title: "Approved late", createdAt: new Date(Date.now() - 80 * DAY), reviewStatus: "approved", reviewApprovedAt: new Date(Date.now() - 5 * DAY) });
    const deliveredLongAgo = await article(websiteId, { title: "Delivered long ago", createdAt: new Date(Date.now() - 200 * DAY), publishedUrl: `${origin}/?p=9` });
    await article(websiteId, { title: "Never delivered", createdAt: new Date(Date.now() - 80 * DAY) });
    await article(websiteId, { title: "Too old", createdAt: new Date(Date.now() - 400 * DAY), publishedUrl: `${origin}/?p=8` });
    const [listed] = await pendingLiveChecks();
    expect(listed.articles.map((a) => a.id)).toEqual([approvedLate.id, deliveredLongAgo.id]);
  });

  it("a live post RepGet's own later delivery took offline is looked for again, and found when its owner puts it back", async () => {
    const { websiteId, origin } = await site();
    const post = await article(websiteId, { publishedUrl: `${origin}/prices/`, firstLiveAt: new Date(Date.now() - 5 * DAY) });
    await delivered(post.id, websiteId, "61", `${origin}/prices/`);
    const read = async () => (await test.db.select({ live: liveOnSiteSql }).from(articles))[0].live;
    expect(await read()).toBe(false);
    const net = fakeWeb({ [`${origin}/prices/`]: { body: wpPost("61", "Renamed") } });
    expect(await checkSites(await pendingLiveChecks(), { fetch: net.fetch })).toMatchObject({ found: 1 });
    expect(await read()).toBe(true);
  });

  it("what was recorded while a website was being read is newer than what the crawl saw", async () => {
    const { websiteId, origin } = await site();
    const post = await article(websiteId, { publishedUrl: `${origin}/prices/` });
    await delivered(post.id, websiteId, "62", `${origin}/prices/`);
    const net = fakeWeb({ [`${origin}/prices/`]: { body: wpPost("62", "Renamed") } });
    // The plugin says the post was taken back just after its page was read.
    const racing = (async (...args: Parameters<NonNullable<LiveCheckDeps["fetch"]>>) => {
      const result = await net.fetch!(...args);
      await test.db.update(articles).set({ updatedAt: new Date(Date.now() + 1_000) }).where(eq(articles.id, post.id));
      return result;
    }) as LiveCheckDeps["fetch"];
    const listed = await pendingLiveChecks();
    expect(await checkSites(listed, { fetch: racing })).toMatchObject({ found: 0 });
    expect((await test.db.select({ live: liveOnSiteSql }).from(articles))[0].live).toBe(false);
    // The next check looks again.
    await test.db.update(articles).set({ updatedAt: new Date(Date.now() - 1_000) });
    expect(await checkSites(listed, { fetch: net.fetch })).toMatchObject({ found: 1 });
  });

  it("a website that did not answer is recorded as unknown, once a day; one that answers 404 is not", async () => {
    const { websiteId, origin } = await site();
    await article(websiteId, { publishedUrl: `${origin}/prices/` });
    const listed = await pendingLiveChecks();
    const events = () => test.db.select({ code: pipelineEvents.code }).from(pipelineEvents).where(eq(pipelineEvents.websiteId, websiteId));
    await checkSites(listed, { fetch: fakeWeb({}).fetch });
    expect(await events()).toEqual([]);
    const down = (async () => ({ ok: false, status: "unavailable", reason: "timeout" })) as LiveCheckDeps["fetch"];
    await checkSites(listed, { fetch: down });
    await checkSites(listed, { fetch: down });
    expect(await events()).toEqual([{ code: "live_lookup_failed" }]);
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

  it("accepts a page whose title and headings were rewritten: by its opening text, or as the post RepGet delivered", async () => {
    const { websiteId, site: row, origin } = await site();
    editor.site = row;
    const opening = [
      "Choosing a wedding photographer in Rome starts with knowing what the day will look like from the first portrait to the last dance.",
      "Most couples we meet want relaxed pictures of their families, the ceremony in full and a few quiet minutes alone in the old town.",
      "This guide walks through the packages photographers offer, what is usually included, and the questions worth asking before you sign anything.",
    ];
    const copied = await article(websiteId, { bodyHtml: opening.map((text) => `<p>${text}</p>`).join("") });
    const post = await article(websiteId, { title: "Where to take engagement photos", publishedUrl: `${origin}/?p=71` });
    await delivered(post.id, websiteId, "71", `${origin}/?p=71`);
    const net = fakeWeb({
      [`${origin}/what-we-charge/`]: { body: articleHtml("What we charge").replace("<p>Powered", `${opening.map((text) => `<p>${text}</p>`).join("")}<p>Powered`) },
      [`${origin}/our-favourite-spots/`]: { body: wpPost("71", "Our favourite spots") },
    });
    web.current = net.fetch as never;
    expect(await confirmPublishedLink(websiteId, copied.id, `${origin}/what-we-charge/`)).toMatchObject({ ok: true });
    expect(await confirmPublishedLink(websiteId, post.id, `${origin}/what-we-charge/`)).toEqual({ ok: false, error: "mismatch" });
    expect(await confirmPublishedLink(websiteId, post.id, `${origin}/our-favourite-spots/`)).toMatchObject({ ok: true });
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
