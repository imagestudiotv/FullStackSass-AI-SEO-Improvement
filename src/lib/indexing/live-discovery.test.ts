import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { articles, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Finding a Free website's waiting article where a new post shows first -
 * its feed, its blog index, its home page - and by its opening paragraphs
 * when the customer changed the title (Daniel, 12 Dec 2026). The web is
 * simulated; nothing leaves the process.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { checkSite, confirmLive, LIVE_DISCOVER_DAYS, LIVE_DISCOVERY_DAILY, LIVE_DISCOVERY_LIMITS, pageIsArticle, pendingLiveChecks, readPage, type LiveCheckDeps } from "./live-check";
import { blogIndexLinks, feedLinks, fingerprint, fingerprintMatches, internalLinks, parseFeed } from "./live-discovery";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.client.exec("delete from articles; delete from site_posts;");
});

type FakePage = { status?: number; body?: string; type?: string; location?: string };

/** Answers like fetchWithinScope, from fixtures, recording every request. */
function fakeWeb(pages: Record<string, FakePage>) {
  const calls: string[] = [];
  const fetch = async (url: string, scope: SiteScope, options: { readBody: (type: string) => boolean }) => {
    let current = url;
    for (let hop = 0; hop < 5; hop++) {
      if (!inScope(current, scope)) return { ok: false, status: "rejected", reason: "off the website" };
      calls.push(current);
      const page = pages[current];
      if (!page) return { ok: false, status: "missing", reason: "404", httpStatus: 404 };
      if (page.location) {
        current = new URL(page.location, current).toString();
        continue;
      }
      const type = page.type ?? "text/html; charset=utf-8";
      return { ok: true, status: 200, finalUrl: current, contentType: type, body: options.readBody(type) ? (page.body ?? "") : null, robotsTag: null };
    }
    return { ok: false, status: "unavailable", reason: "too many redirects" };
  };
  return { fetch: fetch as unknown as LiveCheckDeps["fetch"], calls };
}

const ORIGIN = "https://studio.test";
const scope = siteScope({ url: ORIGIN, domain: "studio.test" });

const INTRO = [
  "Choosing a wedding photographer in Rome starts with knowing what the day will look like from the first portrait to the last dance.",
  "Most couples we meet want relaxed pictures of their families, the ceremony in full and a few quiet minutes alone in the old town.",
  "This guide walks through the packages photographers offer, what is usually included, and the questions worth asking before you sign anything.",
];
const BODY = `<p>${INTRO[0]}</p><h2>What is included</h2><p>${INTRO[1]}</p><h2>Booking</h2><p>${INTRO[2]}</p>`;

const page = (title: string, paragraphs: string[] = [], extra = "") =>
  `<html><head><title>${title} | Studio</title>${extra}</head><body><header><nav><a href="/blog/">Blog</a><a href="/contact/">Contact</a></nav></header><main><h1>${title}</h1>${paragraphs.map((p) => `<p>${p}</p>`).join("")}</main><footer><a href="/privacy/">Privacy</a></footer></body></html>`;

describe("the text fingerprint", () => {
  it("matches a page carrying the article's opening paragraphs, whatever its title; not an unrelated page", () => {
    const print = fingerprint(BODY);
    expect(print.length).toBeGreaterThanOrEqual(8);
    expect(fingerprintMatches(print, `Intro by the studio. ${INTRO.join(" ")} More text here.`)).toBe(true);
    expect(fingerprintMatches(print, "Engagement sessions in Trastevere: where to go, when the light is best, and what to wear for relaxed pictures.")).toBe(false);
    // A short article proves nothing.
    expect(fingerprint("<p>Short text.</p>")).toEqual([]);
    expect(fingerprintMatches([], INTRO.join(" "))).toBe(false);

    const edited = readPage(page("Our prices for your big day", INTRO));
    expect(pageIsArticle({ title: "Wedding photography prices in Rome", headings: [], fingerprint: print }, edited)).toBe(true);
    expect(pageIsArticle({ title: "Wedding photography prices in Rome", headings: [] }, edited)).toBe(false);
    expect(pageIsArticle({ title: "Wedding photography prices in Rome", headings: [], fingerprint: print }, readPage(page("Other", ["Nothing in common with the article at all, really, nothing."])))).toBe(false);
  });
});

describe("feeds", () => {
  it("finds the feeds a page announces, posts before comments", () => {
    const html = `<html><head>
      <link rel="alternate" type="application/rss+xml" href="/comments/feed/">
      <link rel="alternate" type="application/rss+xml" title="Posts" href="https://studio.test/feed/">
      <link rel="alternate" type="application/atom+xml" href="/atom.xml">
      <link rel="alternate" hreflang="it" href="/it/">
      <link rel="stylesheet" href="/style.css"></head></html>`;
    expect(feedLinks(html, ORIGIN)).toEqual([`${ORIGIN}/feed/`, `${ORIGIN}/atom.xml`, `${ORIGIN}/comments/feed/`]);
  });

  it("reads RSS 2.0 (CDATA, entities, guid) and Atom; refuses what is not a feed", () => {
    const rss = `<?xml version="1.0"?><rss version="2.0"><channel><title>Studio</title>
      <item><title><![CDATA[Wedding prices & packages]]></title><link>https://studio.test/wedding-prices/</link><pubDate>Fri, 11 Dec 2026 09:00:00 GMT</pubDate></item>
      <item><title>Caf&#233; portraits</title><guid isPermaLink="true">https://studio.test/cafe-portraits/</guid></item>
      <item><title>No link</title><guid isPermaLink="false">abc-123</guid></item>
    </channel></rss>`;
    expect(parseFeed(rss, ORIGIN)).toEqual([
      { url: `${ORIGIN}/wedding-prices/`, title: "Wedding prices & packages", at: Date.parse("2026-12-11T09:00:00Z") },
      { url: `${ORIGIN}/cafe-portraits/`, title: "Café portraits", at: null },
    ]);
    const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Studio</title>
      <entry><title type="html">Engagement tips</title><link rel="alternate" href="/engagement-tips/"/><link rel="replies" href="/engagement-tips/#comments"/><updated>2026-12-10T08:00:00Z</updated></entry>
    </feed>`;
    expect(parseFeed(atom, ORIGIN)).toEqual([{ url: `${ORIGIN}/engagement-tips/`, title: "Engagement tips", at: Date.parse("2026-12-10T08:00:00Z") }]);
    expect(parseFeed("<html><body>Not a feed</body></html>", ORIGIN)).toBeNull();
  });
});

describe("links", () => {
  it("finds the blog index in the site's language, by address or by link text", () => {
    const html = (links: string) => `<html><body><nav>${links}</nav></body></html>`;
    expect(blogIndexLinks(html('<a href="/servizi/">Servizi</a><a href="/it/articoli/">Leggi</a>'), ORIGIN, scope)).toEqual([`${ORIGIN}/it/articoli/`]);
    expect(blogIndexLinks(html('<a href="/ro/stiri">Știri</a>'), ORIGIN, scope)).toEqual([`${ORIGIN}/ro/stiri`]);
    expect(blogIndexLinks(html('<a href="/aktuelles/">Aktuelles</a><a href="/journal">Unser Journal</a>'), ORIGIN, scope)).toEqual([`${ORIGIN}/aktuelles/`, `${ORIGIN}/journal`]);
    expect(blogIndexLinks(html('<a href="/le-coin/">Actualités</a>'), ORIGIN, scope)).toEqual([`${ORIGIN}/le-coin/`]);
    expect(blogIndexLinks(html('<a href="/noticias/">Noticias</a><a href="https://other.test/blog/">Blog</a><a href="/a/b/blog/">Blog</a>'), ORIGIN, scope)).toEqual([`${ORIGIN}/noticias/`]);
  });

  it("keeps a page's links that could be articles: on the site, not menus, legal, archives or files, slugs first", () => {
    const html = `<html><body>
      <header><a href="/portfolio-weddings-rome/">Menu link</a></header>
      <main>
        <a href="/">Home</a><a href="/about/">About</a><a href="/contatti/">Contatti</a><a href="/category/weddings/">Weddings</a>
        <a href="/tag/rome/">Rome</a><a href="/blog/page/2/">Older</a><a href="/wp-content/uploads/a.jpg">Picture</a><a href="mailto:a@b.test">Mail</a>
        <a href="https://other.test/x-y-z/">Elsewhere</a><a href="/blog/">All posts</a>
        <a href="/gallery">Gallery</a>
        <a href="/wedding-photography-prices-in-rome/">Our prices for your big day</a>
        <a href="/wedding-photography-prices-in-rome/#comments">Comments</a>
        <a href="https://www.studio.test/engagement-photo-tips/">Engagement tips</a>
      </main>
      <footer><a href="/cookie-policy/">Cookies</a></footer></body></html>`;
    expect(internalLinks(html, ORIGIN, scope)).toEqual([
      { url: `${ORIGIN}/wedding-photography-prices-in-rome/`, text: "Our prices for your big day" },
      { url: "https://www.studio.test/engagement-photo-tips/", text: "Engagement tips" },
      { url: `${ORIGIN}/gallery`, text: "Gallery" },
    ]);
  });
});

describe("checkSite with discovery", () => {
  async function siteWith(...titles: string[]) {
    const seeded = await seedWebsite(test, { status: "active" });
    await test.db.update(websites).set({ url: ORIGIN, domain: "studio.test", sitemapUrl: null }).where(eq(websites.id, seeded.websiteId));
    const rows = [];
    for (const [index, title] of titles.entries()) {
      const [row] = await test.db
        .insert(articles)
        .values({ websiteId: seeded.websiteId, title, slug: null, status: "draft", bodyHtml: index === 1 ? BODY : `<p>${title} text.</p>` })
        .returning();
      rows.push(row);
    }
    const [listed] = await pendingLiveChecks();
    return { listed, rows };
  }

  it("finds one article in the feed and an edited one by its opening paragraphs, within the request cap", async () => {
    const { listed, rows } = await siteWith("Five engagement shoot locations", "Wedding photography prices in Rome");
    const [feedArticle, editedArticle] = rows;
    const net = fakeWeb({
      [`${ORIGIN}/`]: {
        body: `<html><head><link rel="alternate" type="application/rss+xml" href="/feed/"></head><body><main>
          <a href="/our-prices-for-your-big-day/">Our prices for your big day</a><a href="/old-news-item/">Old</a></main></body></html>`,
      },
      [`${ORIGIN}/feed/`]: {
        type: "application/rss+xml",
        body: `<rss version="2.0"><channel><item><title>Five engagement shoot locations</title><link>${ORIGIN}/engagement-locations/</link></item></channel></rss>`,
      },
      [`${ORIGIN}/engagement-locations/`]: { body: page("Five engagement shoot locations", ["Some text about locations in the city centre for everyone."]) },
      [`${ORIGIN}/our-prices-for-your-big-day/`]: { body: page("Our prices for your big day", INTRO) },
      [`${ORIGIN}/old-news-item/`]: { body: page("An old post", ["Nothing to do with it, an older text about something else entirely."]) },
    });

    // Without discovery: sitemaps only (none here), no home page, no feed.
    const daily = fakeWeb({});
    const plain = await checkSite(listed, { fetch: daily.fetch }, undefined, { discover: false });
    expect(plain.found).toEqual([]);
    expect(daily.calls.some((url) => url === `${ORIGIN}/` || url.includes("feed"))).toBe(false);

    const outcome = await checkSite(listed, { fetch: net.fetch }, undefined, { discover: true });
    expect(outcome.found).toEqual(
      expect.arrayContaining([
        { articleId: feedArticle.id, url: `${ORIGIN}/engagement-locations/`, via: "feed" },
        { articleId: editedArticle.id, url: `${ORIGIN}/our-prices-for-your-big-day/`, via: "homepage" },
      ]),
    );
    expect(outcome.found).toHaveLength(2);
    const discoveryCalls = net.calls.length - daily.calls.length;
    expect(discoveryCalls).toBeLessThanOrEqual(LIVE_DISCOVERY_LIMITS.requests);
    // The home page once, the first feed that parsed, then only the pages worth confirming.
    expect(net.calls.filter((url) => url === `${ORIGIN}/`)).toHaveLength(1);
    expect(net.calls).not.toContain(`${ORIGIN}/rss.xml`);
    expect(net.calls).not.toContain(`${ORIGIN}/old-news-item/`);
    expect(outcome.requests).toBe(net.calls.length);
  });

  it("never passes the request cap on a site full of links", async () => {
    const { listed } = await siteWith("Wedding photography prices in Rome");
    const links = Array.from({ length: 60 }, (_, i) => `<a href="/post-number-${i}-about-things/">Post ${i}</a>`).join("");
    const pages: Record<string, FakePage> = { [`${ORIGIN}/`]: { body: `<html><body><main>${links}</main><nav><a href="/news/">News</a></nav></body></html>` } };
    pages[`${ORIGIN}/news/`] = { body: `<html><body><main>${links}</main></body></html>` };
    for (let i = 0; i < 60; i++) pages[`${ORIGIN}/post-number-${i}-about-things/`] = { body: page(`Post ${i}`, ["Unrelated text for this test page, nothing shared at all."]) };
    const net = fakeWeb(pages);
    const daily = fakeWeb({});
    await checkSite(listed, { fetch: daily.fetch }, undefined, { discover: false });

    const outcome = await checkSite(listed, { fetch: net.fetch }, undefined, { discover: true });
    expect(outcome.found).toEqual([]);
    expect(net.calls.length - daily.calls.length).toBeLessThanOrEqual(LIVE_DISCOVERY_LIMITS.requests);
    expect(net.calls).toContain(`${ORIGIN}/news/`);

    // The daily run makes fewer.
    const everyday = fakeWeb(pages);
    await checkSite(listed, { fetch: everyday.fetch });
    expect(everyday.calls.length - daily.calls.length).toBeLessThanOrEqual(LIVE_DISCOVERY_DAILY);
  });

  it("the daily run looks there too, on any plan, for a website with a recent article; not for one whose articles are all old", async () => {
    const { listed, rows } = await siteWith("Five engagement shoot locations");
    const pages = {
      [`${ORIGIN}/`]: { body: `<html><head><link rel="alternate" type="application/rss+xml" href="/feed/"></head><body></body></html>` },
      [`${ORIGIN}/feed/`]: {
        type: "application/rss+xml",
        body: `<rss version="2.0"><channel><item><title>Five engagement shoot locations</title><link>${ORIGIN}/engagement-locations/</link></item></channel></rss>`,
      },
      [`${ORIGIN}/engagement-locations/`]: { body: page("Five engagement shoot locations", ["Some text about locations in the city centre for everyone."]) },
    };
    expect(listed.discover).toBe(true);
    expect((await checkSite(listed, { fetch: fakeWeb(pages).fetch })).found).toEqual([{ articleId: rows[0].id, url: `${ORIGIN}/engagement-locations/`, via: "feed" }]);

    await test.db.update(articles).set({ createdAt: new Date(Date.now() - (LIVE_DISCOVER_DAYS + 5) * 24 * 3_600_000) });
    const [older] = await pendingLiveChecks();
    expect(older.discover).toBe(false);
    const net = fakeWeb(pages);
    expect((await checkSite(older, { fetch: net.fetch })).found).toEqual([]);
    expect(net.calls).not.toContain(`${ORIGIN}/`);
  });
});

describe("lists of posts and the fingerprint's limits (review, 12 Dec 2026)", () => {
  const facts = { title: "Wedding photography prices in Rome", headings: [], fingerprint: fingerprint(BODY) };
  const listing = (bodyClass: string, extra = "") =>
    `<html><head><title>Blog | Studio</title>${extra}</head><body class="${bodyClass}"><main><h1>Blog</h1>
      <h2><a href="/wedding-photography-prices-in-rome/">Wedding photography prices in Rome</a></h2>${INTRO.map((p) => `<p>${p}</p>`).join("")}
      <h2><a href="/other-post/">Another post</a></h2><p>Its text.</p></main></body></html>`;

  it("never takes a blog index or archive for the article, even with its title and full text", async () => {
    const net = fakeWeb({ [`${ORIGIN}/blog/`]: { body: listing("blog") }, [`${ORIGIN}/category/weddings/`]: { body: listing("archive category") } });
    expect(await confirmLive(`${ORIGIN}/blog/`, scope, facts, { fetch: net.fetch })).toEqual({ status: "not_article" });
    expect(await confirmLive(`${ORIGIN}/category/weddings/`, scope, facts, { fetch: net.fetch })).toEqual({ status: "not_article" });
    // No body class: three linked titles make it a list too.
    const three = listing("").replace("</main>", `<h2><a href="/third/">Third</a></h2></main>`);
    expect(readPage(three).listing).toBe(true);
  });

  it("still finds a real post with a related-posts box (og:type article, body class single)", () => {
    const related = `<h2><a href="/a/">A</a></h2><h2><a href="/b/">B</a></h2><h2><a href="/c/">C</a></h2>`;
    expect(readPage(page("Wedding photography prices in Rome", INTRO, `<meta property="og:type" content="article">`).replace("</main>", `${related}</main>`)).listing).toBe(false);
    expect(readPage(page("Wedding photography prices in Rome", INTRO).replace("<body>", `<body class="post-template single single-post">`)).listing).toBe(false);
    expect(readPage(page("Wedding photography prices in Rome", INTRO)).listing).toBe(false);
  });

  it("matches by opening text only on a page that is its own canonical", async () => {
    const edited = (canonical: string) => page("Our prices for your big day", INTRO, `<link rel="canonical" href="${canonical}">`);
    const net = fakeWeb({
      [`${ORIGIN}/our-prices/`]: { body: edited(`https://www.studio.test/our-prices?x=1`) },
      [`${ORIGIN}/copy-of-prices/`]: { body: edited(`${ORIGIN}/somewhere-else/`) },
    });
    expect(await confirmLive(`${ORIGIN}/our-prices/`, scope, facts, { fetch: net.fetch })).toMatchObject({ status: "live" });
    expect(await confirmLive(`${ORIGIN}/copy-of-prices/`, scope, facts, { fetch: net.fetch })).toEqual({ status: "mismatch" });
  });

  it("a page of three linked headings under the article's own title is the article with its related posts, not a list", async () => {
    const linked = ["first", "second", "third"].map((slug) => `<h2><a href="/${slug}/">The ${slug} other post</a></h2>`).join("");
    const shell = (h1: string) => `<html><head><title>Studio</title></head><body><main><h1>${h1}</h1><p>${INTRO[0]}</p>${linked}</main></body></html>`;
    const net = fakeWeb({
      [`${ORIGIN}/prices/`]: { body: shell("Wedding photography prices in Rome") },
      [`${ORIGIN}/journal/`]: { body: shell("Journal") },
      // The article's own title is one of the linked ones: a list showing it first.
      [`${ORIGIN}/latest/`]: { body: shell(`<a href="/prices/">Wedding photography prices in Rome</a>`) },
    });
    expect(await confirmLive(`${ORIGIN}/prices/`, scope, facts, { fetch: net.fetch })).toEqual({ status: "live", url: `${ORIGIN}/prices/` });
    expect(await confirmLive(`${ORIGIN}/journal/`, scope, facts, { fetch: net.fetch })).toEqual({ status: "not_article" });
    expect(await confirmLive(`${ORIGIN}/latest/`, scope, facts, { fetch: net.fetch })).toEqual({ status: "not_article" });
    // An archive's body class still settles it, whatever its heading says.
    expect(await confirmLive(`${ORIGIN}/tag/`, scope, facts, { fetch: fakeWeb({ [`${ORIGIN}/tag/`]: { body: shell("Wedding photography prices in Rome").replace("<body>", `<body class="archive tag">`) } }).fetch })).toEqual({
      status: "not_article",
    });
  });

  it("finds an article with a rewritten title by its opening text in the daily check too", async () => {
    const seeded = await seedWebsite(test, { status: "active" });
    await test.db.update(websites).set({ url: ORIGIN, domain: "studio.test", sitemapUrl: null }).where(eq(websites.id, seeded.websiteId));
    const [row] = await test.db
      .insert(articles)
      .values({ websiteId: seeded.websiteId, title: "Wedding photography prices in Rome", slug: "wedding-photography-prices-in-rome", status: "draft", bodyHtml: BODY })
      .returning();
    const [listed] = await pendingLiveChecks();
    // Published at its own slug, with the title rewritten: only the opening text says it is the article.
    const pages = {
      [`${ORIGIN}/sitemap.xml`]: { type: "application/xml", body: `<?xml version="1.0"?><urlset><url><loc>${ORIGIN}/wedding-photography-prices-in-rome/</loc></url></urlset>` },
      [`${ORIGIN}/wedding-photography-prices-in-rome/`]: { body: page("Our prices for your big day", INTRO) },
    };
    const found = (await checkSite(listed, { fetch: fakeWeb(pages).fetch }, undefined, { discover: false })).found;
    expect(found.map((entry) => entry.articleId)).toEqual([row.id]);
  });
});
