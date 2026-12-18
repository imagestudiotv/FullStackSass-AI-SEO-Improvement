import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  adminAuditLog,
  articles,
  backlinkRequests,
  blogCategories,
  blogOwnArticles,
  blogPosts,
  networkSites,
  organization,
  placements,
  platformControls,
  publicationDispatches,
  publishLogs,
  websites,
} from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * "Made with RepGet": RepGet's own articles posted to its blog. Posted once
 * and only on an administrator's press, links to other websites kept in this
 * category only, and the Partner Network open to this one website only.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
const STORE = "https://store.example/storage/v1/object/public/article-images/";
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const requireAdmin = vi.hoisted(() => vi.fn(async () => ({ email: "ops@repget.test" })));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const notifyIndexNow = vi.hoisted(() => vi.fn());
vi.mock("@/lib/indexnow", () => ({ notifyIndexNow }));
const scheduleTeamEngagement = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/blog/team-engagement", () => ({ scheduleTeamEngagement }));
const markFirst = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/publishing/policy", () => ({ markFirstArticleSentAndContinue: markFirst }));
const storage = vi.hoisted(() => ({ stored: 0 }));
vi.mock("@/lib/images/storage", async (original) => ({
  ...(await original<typeof import("@/lib/images/storage")>()),
  isImageStorageConfigured: () => true,
  storedImagePrefix: () => STORE,
  readStoredFile: async (path: string) => (path.includes("missing") ? null : { data: PNG, size: PNG.length }),
  storeArticleImage: async (folder: string, sub: string) => `${STORE}${folder}/${sub}/copy-${(storage.stored += 1)}.png`,
}));
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

import { approveOwnArticle, ownArticlesPage, previewOwnArticle, restoreOwnArticle, setOwnWebsiteInNetwork, skipOwnArticle } from "@/lib/admin/blog-made-with";
import { reviewHash } from "@/lib/articles/review";
import { linksForCategory } from "@/lib/blog/autopilot/links";
import { rewriteCandidates, startRewriteBatch } from "@/lib/blog/rewrite/store";
import { tableOfContents, withHeadingIds } from "@/lib/blog/shared";
import { isWebsiteConnected } from "@/lib/publishing/website-connection";
import { siteUrl } from "@/lib/site-url";

import { MADE_WITH_SLUG, RECOMMENDED_HEADING_ID } from "./category";
import { articleAsPost, postLocale, SHORT_ANSWER_MAX } from "./convert";
import { ownHost } from "./own-website";
import { refreshOwnArticlePost } from "./post";

const BODY = [
  '<aside data-repget-block="banner-header" style="padding:8px"><p>Try RepGet</p></aside>',
  "<p>An introduction with words.</p>",
  '<h2 id="article-tldr">TL;DR</h2><ul><li>First point</li><li>Second point</li></ul>',
  '<p><strong>Contents</strong></p><ul><li><a href="#choose-a-topic">Choose a topic</a></li><li><a href="#measure">Measure</a></li><li><a href="#faq">FAQ</a></li></ul>',
  `<h2 id="choose-a-topic">Choose a topic</h2><p>See <a href="#measure">how to measure</a> and a <a href="https://partner.example/guide">partner guide</a>.</p>`,
  `<img src="${STORE}site/article/graphic.png" alt="A graphic" width="100" height="50">`,
  '<h2 id="measure">Measure</h2><p>Count the visits.</p>',
  '<h2 id="faq">FAQ</h2><h3>How long?</h3><p>Weeks.</p>',
  '<h2 id="article-contact">Contact RepGet</h2><div data-repget-block="contact" style="padding:8px"><p>hello@example.com</p></div>',
  '<h2 id="article-sources">Sources</h2><ul><li><a href="https://docs.example/page">A page, Docs</a></li></ul>',
  '<h2 id="article-recommended">Recommended</h2><ul><li><a href="https://www.example.com/other">Another article</a></li></ul>',
  '<p><small>This article was powered by <a href="https://www.repget.com/">RepGet</a></small></p>',
].join("");

let test: TestDb;
const own = randomUUID();
const other = randomUUID();

async function article(fields: Partial<typeof articles.$inferInsert> = {}): Promise<string> {
  const [row] = await test.db
    .insert(articles)
    .values({ websiteId: own, title: "How to choose a topic", slug: "how-to-choose-a-topic", metaDescription: "A short guide.", bodyHtml: BODY, imageUrl: `${STORE}site/article/cover.png`, imageAlt: "Cover", targetKeyword: "choose a topic", status: "draft", ...fields })
    .returning({ id: articles.id });
  return row.id;
}
const posts = () => test.db.select().from(blogPosts);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  await test.db.insert(organization).values([
    { id: "owner", name: "Image Studio", slug: "owner", createdAt: new Date() },
    { id: "someone", name: "Someone", slug: "someone", createdAt: new Date() },
  ]);
  await test.db.insert(websites).values([
    { id: own, organizationId: "owner", url: siteUrl(), domain: ownHost(), status: "ready", language: "English" },
    { organizationId: "owner", url: "https://imagestudio.com", domain: "imagestudio.com", status: "ready" },
    // Anyone can type RepGet's address: this one is not its own website.
    { id: other, organizationId: "someone", url: siteUrl(), domain: ownHost(), status: "ready" },
  ]);
});

beforeEach(async () => {
  for (const table of [blogOwnArticles, placements, backlinkRequests, articles, blogPosts, platformControls, networkSites, adminAuditLog]) await test.db.delete(table);
  vi.clearAllMocks();
});

describe("the category", () => {
  it("comes with the migration, in every language, and keeps one already there", async () => {
    const [category] = await test.db.select().from(blogCategories).where(eq(blogCategories.slug, MADE_WITH_SLUG));
    expect(category.name).toBe("Made with RepGet");
    expect(category.blurb).toContain("RepGet's AI-powered content platform");
    expect(Object.keys(category.translations).sort()).toEqual(["de", "es", "fr", "it", "ro"]);

    const before = await createTestDb({ through: "0125_network_dec17" });
    await before.db.insert(blogCategories).values({ name: "Our examples", slug: MADE_WITH_SLUG, blurb: "Mine", sortOrder: 9 });
    const { applyMigration } = await import("@/test/db");
    await applyMigration(before.client, "0129_made_with_repget");
    const kept = await before.db.select().from(blogCategories).where(eq(blogCategories.slug, MADE_WITH_SLUG));
    expect(kept.map((row) => row.name)).toEqual(["Our examples"]);
  });

  it("is the only one that keeps links to other websites", () => {
    const rules = { siteOrigin: "https://www.repget.com", siteHosts: new Set(["www.repget.com", "repget.com"]) };
    const html = '<p><a href="https://partner.example/a">Partner</a> and <a href="https://www.repget.com/tools">tools</a></p>';
    expect(linksForCategory(html, MADE_WITH_SLUG, rules)).toEqual({ html, removed: [] });
    for (const slug of ["guides", "comparisons", "customer-stories", "Made with RepGet", "", null, undefined]) {
      const checked = linksForCategory(html, slug, rules);
      expect(checked.html).not.toContain("partner.example");
      expect(checked.html).toContain("https://www.repget.com/tools");
    }
  });
});

describe("the article as a blog post", () => {
  const made = articleAsPost(BODY);

  it("leaves out what the blog draws itself, and moves the intro and TL;DR to their boxes", () => {
    expect(made.bodyHtml).not.toMatch(/Contents|data-repget-block="contact"|Contact RepGet|powered by|article-tldr|article-sources|An introduction with words/);
    expect(made.shortAnswer).toBe("An introduction with words.");
    expect(made.tldr).toEqual(["First point", "Second point"]);
    expect(made.sources).toEqual([{ label: "A page, Docs", url: "https://docs.example/page" }]);
  });

  it("keeps the links, blocks and headings, and the page's contents list leads to them", () => {
    expect(made.bodyHtml).toContain('href="#measure"');
    expect(made.bodyHtml).toMatch(/href="https:\/\/partner\.example\/guide"[^>]*rel="noopener"/);
    expect(made.bodyHtml).toContain("Another article");
    const toc = tableOfContents(made.bodyHtml);
    expect(toc.map((entry) => entry.id)).toEqual(["choose-a-topic", "measure", "faq"]);
    for (const entry of toc) expect(withHeadingIds(made.bodyHtml)).toContain(`id="${entry.id}"`);
  });

  it("keeps the header and footer banners as the customer's article has them (client, 18 Dec 2026)", () => {
    expect(made.bodyHtml).toMatch(/<aside data-repget-block="banner-header" style="padding:8px"[^>]*><p>Try RepGet<\/p><\/aside>/);
    const footer = articleAsPost(`<p>Intro.</p><h2>A</h2><p>b</p><aside data-repget-block="banner-footer" aria-label="From RepGet" style="padding:16px"><a href="https://www.repget.com/" style="color:#ffffff">Start</a></aside>`);
    expect(footer.bodyHtml).toContain('data-repget-block="banner-footer"');
    expect(footer.bodyHtml).toMatch(/<a href="https:\/\/www\.repget\.com\/" style="color:#ffffff"/);
  });

  it("takes a TL;DR the writer did not mark, by its heading", () => {
    const made = articleAsPost("<p>Intro.</p><h2>En bref</h2><ul><li>Un point</li></ul><h2>A</h2><p>b</p>");
    expect(made.tldr).toEqual(["Un point"]);
    expect(made.bodyHtml).not.toContain("En bref");
  });

  it("fills the short answer from the intro's paragraphs within its limit, and leaves the rest in the text, never in both", () => {
    const linked = articleAsPost('<p>First words.</p><p>See <a href="https://partner.example/">a partner</a>.</p><h2>A</h2><p>b</p>');
    expect(linked.shortAnswer).toBe("First words.");
    expect(linked.bodyHtml).not.toContain("First words.");
    expect(linked.bodyHtml).toContain("partner.example");

    // A link to RepGet's own website does not keep the intro out of the Short answer: its words stay, as plain text.
    const own = articleAsPost(`<p>Use a free <a href="${siteUrl()}/tools/checker">checker</a> first.</p><p>Then <a href="/pricing">compare</a>.</p><h2>A</h2><p>b</p>`);
    expect(own.shortAnswer).toBe("Use a free checker first. Then compare.");
    expect(own.bodyHtml).not.toContain("Use a free");
    const relativeOther = articleAsPost('<p>See <a href="//partner.example/x">this</a>.</p><h2>A</h2><p>b</p>');
    expect(relativeOther.shortAnswer).toBe("");
    expect(relativeOther.bodyHtml).toContain("partner.example");

    const long = "word ".repeat(150).trim();
    const over = articleAsPost(`<p>${long}</p><p>${long}</p><h2>A</h2><p>b</p>`);
    expect(over.shortAnswer).toBe(long);
    expect(over.shortAnswer.length).toBeLessThanOrEqual(SHORT_ANSWER_MAX);
    expect(over.bodyHtml.split(long)).toHaveLength(2);

    const none = articleAsPost("<h2>A</h2><p>b</p>");
    expect([none.shortAnswer, none.bodyHtml.includes("<p>b</p>")]).toEqual(["", true]);
  });

  it("keeps a TL;DR the post's field cannot hold in the text", () => {
    const long = articleAsPost(`<h2 id="article-tldr">TL;DR</h2><ul><li>${"word ".repeat(90)}</li></ul><h2>A</h2><p>b</p>`);
    expect(long.tldr).toEqual([]);
    expect(long.bodyHtml).toContain("article-tldr");
  });

  it("names the Recommended block as the articles do", async () => {
    const { BLOCK_IDS } = await import("@/lib/articles/article-blocks");
    expect(RECOMMENDED_HEADING_ID).toBe(BLOCK_IDS.recommended);
  });

  it("takes the article's language, else the website's, else English", () => {
    expect(postLocale("it", "English")).toBe("it");
    expect(postLocale(null, "Romanian")).toBe("ro");
    expect(postLocale(null, "pt-BR")).toBe("en");
  });
});

describe("posting", () => {
  it("shows a finished article and posts nothing by itself", async () => {
    const id = await article();
    await article({ title: "Still being written", status: "generating", bodyHtml: null });
    await article({ websiteId: other, title: "Someone else's" });
    const page = await ownArticlesPage();
    expect(page.state === "ready" && page.website.workspace).toBe("Image Studio");
    expect(page.state === "ready" && page.waiting.map((row) => [row.id, row.held])).toEqual([[id, null]]);
    expect((await previewOwnArticle(id))?.post).toMatchObject({ title: "How to choose a topic", shortAnswer: "An introduction with words.", tldr: ["First point", "Second point"], featuredImage: { alt: "Cover" } });
    expect(await posts()).toEqual([]);
  });

  it("makes a normal blog post once, and the article is published at its address", async () => {
    const id = await article();
    const first = await approveOwnArticle(id);
    expect(first).toMatchObject({ ok: true, data: { posted: true, coverMissing: false, url: `${siteUrl()}/blog/how-to-choose-a-topic` } });
    const second = await approveOwnArticle(id);
    expect(second).toMatchObject({ ok: true, data: { posted: false, postId: first.ok ? first.data.postId : "" } });

    const [post, ...more] = await posts();
    expect(more).toEqual([]);
    expect(post).toMatchObject({ title: "How to choose a topic", category: "Made with RepGet", status: "published", locale: "en", description: "A short guide.", primaryKeyword: "choose a topic", author: "Dumitru Culiuc", createdBy: "ops@repget.test", featuredImageAlt: "Cover" });
    expect(post.featuredImageUrl).toContain("/blog/posts/en/copy-");
    expect(post.bodyHtml).toContain("partner.example/guide");
    expect(post.bodyHtml).toContain('data-repget-block="banner-header"');
    expect(post).toMatchObject({ shortAnswer: "An introduction with words.", tldr: ["First point", "Second point"] });
    expect(post.bodyHtml).not.toContain("An introduction with words.");
    expect(post.bodyHtml).toContain("/blog/posts/en/copy-");
    expect(post.bodyHtml).not.toContain("site/article/graphic.png");

    const [row] = await test.db.select().from(articles).where(eq(articles.id, id));
    expect(row).toMatchObject({ status: "published", publishedUrl: `${siteUrl()}/blog/how-to-choose-a-topic`, bodyHtml: BODY });
    expect(row.firstLiveAt).not.toBeNull();
    const [dispatch] = await test.db.select().from(publicationDispatches).where(eq(publicationDispatches.articleId, id));
    expect(dispatch).toMatchObject({ status: "sent", remoteStatus: "publish", late: false, revisionHash: reviewHash(row) });
    expect(await test.db.select().from(publishLogs).where(eq(publishLogs.articleId, id))).toHaveLength(1);
    expect(markFirst).toHaveBeenCalledTimes(1);
    expect(notifyIndexNow).toHaveBeenCalledTimes(1);
    expect(scheduleTeamEngagement).toHaveBeenCalledTimes(1);
    expect((await test.db.select().from(adminAuditLog)).map((entry) => entry.action)).toEqual(["blog.own_article_posted"]);
    const page = await ownArticlesPage();
    expect(page.state === "ready" && [page.waiting.length, page.decided[0].post?.path]).toEqual([0, "/blog/how-to-choose-a-topic"]);
  });

  it("never overwrites a later edit of the blog post", async () => {
    const id = await article();
    await approveOwnArticle(id);
    await test.db.update(blogPosts).set({ title: "Edited by hand" });
    await approveOwnArticle(id);
    expect((await posts()).map((post) => post.title)).toEqual(["Edited by hand"]);
  });

  it("rebuilds a post made before by hand: a dry run writes nothing, then only the article's parts change, once", async () => {
    const id = await article();
    await approveOwnArticle(id);
    const [made] = await posts();
    // As the post was made before 18 Dec 2026: no banners, no short answer.
    const old = made.bodyHtml.replace(/<aside[\s\S]*?<\/aside>/, "");
    await test.db.update(blogPosts).set({ title: "Edited by hand", bodyHtml: old, shortAnswer: null });
    const copies = storage.stored;

    const dry = await refreshOwnArticlePost(id, "ops@repget.test", { dry: true });
    expect(dry).toMatchObject({ dry: true, changed: ["bodyHtml", "shortAnswer"], picturesToCopy: 0, postId: made.id });
    expect((await posts())[0]).toMatchObject({ bodyHtml: old, shortAnswer: null });

    const done = await refreshOwnArticlePost(id, "ops@repget.test");
    expect(done.changed).toEqual(["bodyHtml", "shortAnswer"]);
    const [post] = await posts();
    expect(post).toMatchObject({ title: "Edited by hand", bodyHtml: made.bodyHtml, shortAnswer: "An introduction with words.", updatedBy: "ops@repget.test" });
    expect(storage.stored).toBe(copies);
    expect((await refreshOwnArticlePost(id, "ops@repget.test")).changed).toEqual([]);
    expect((await test.db.select().from(adminAuditLog)).map((entry) => entry.action)).toEqual(["blog.own_article_posted", "blog.post_saved"]);
    await expect(refreshOwnArticlePost(await article({ title: "Never posted" }), "ops@repget.test")).rejects.toThrow(/no blog post/);
  });

  it("gives a taken address a number, and says when the cover could not be copied", async () => {
    await test.db.insert(blogPosts).values({ slug: "how-to-choose-a-topic", title: "Older", category: "Guides", author: "RepGet team" });
    const id = await article({ imageUrl: `${STORE}site/missing.png` });
    expect(await approveOwnArticle(id)).toMatchObject({ ok: true, data: { url: `${siteUrl()}/blog/how-to-choose-a-topic-2`, coverMissing: true } });
  });

  it("refuses an article the team has not approved, one of another website, and one skipped until it is put back", async () => {
    const held = await article({ reviewStatus: "pending" });
    expect(await approveOwnArticle(held)).toMatchObject({ ok: false, error: expect.stringContaining("team's review") });
    const changed = await article({ reviewStatus: "approved", reviewApprovedHash: "another" });
    expect(await approveOwnArticle(changed)).toMatchObject({ ok: false, error: expect.stringContaining("changed after") });
    expect(await approveOwnArticle(await article({ websiteId: other }))).toMatchObject({ ok: false });
    expect(await approveOwnArticle("not-an-id")).toMatchObject({ ok: false });
    expect(await posts()).toEqual([]);

    const id = await article({ title: "Later" });
    expect(await skipOwnArticle(id)).toMatchObject({ ok: true });
    const skipped = await ownArticlesPage();
    expect(skipped.state === "ready" && skipped.waiting.some((row) => row.id === id)).toBe(false);
    expect(await restoreOwnArticle(id)).toMatchObject({ ok: true });
    const back = await ownArticlesPage();
    expect(back.state === "ready" && back.waiting.some((row) => row.id === id)).toBe(true);
  });

  it("is for administrators only", async () => {
    const id = await article();
    requireAdmin.mockRejectedValueOnce(new Error("not an administrator"));
    await expect(approveOwnArticle(id)).rejects.toThrow("not an administrator");
    expect(await posts()).toEqual([]);
  });

  it("is never offered to the blog's rewriter, which would remove its links", async () => {
    const id = await article();
    const result = await approveOwnArticle(id);
    const postId = result.ok ? result.data.postId : "";
    expect(await rewriteCandidates([{ url: `${siteUrl()}/blog/how-to-choose-a-topic`, clicks: 3, impressions: 900 }])).toEqual([]);
    await expect(startRewriteBatch({ postIds: [postId], publishWhenPasses: false, costCapUsd: 1, source: "pasted" as never, requestedBy: "ops@repget.test" })).rejects.toThrow("cannot be rewritten");
  });
});

describe("the Partner Network", () => {
  it("is open to RepGet's own website only, once switched on and posted to", async () => {
    expect(await isWebsiteConnected(own)).toBe(false);
    const id = await article();
    await approveOwnArticle(id);
    // Posting alone switches nothing on.
    expect(await isWebsiteConnected(own)).toBe(false);
    expect(await test.db.select().from(networkSites)).toEqual([]);

    expect(await setOwnWebsiteInNetwork(true)).toEqual({ ok: true, data: { enabled: true } });
    expect(await isWebsiteConnected(own)).toBe(true);
    // The same address in another workspace, and any other website, gain nothing.
    expect(await isWebsiteConnected(other)).toBe(false);
    const [site] = await test.db.select().from(networkSites);
    expect(site).toMatchObject({ websiteId: own, acceptingLinks: true });

    // Without a published post in the category it is not connected.
    await test.db.update(blogPosts).set({ status: "draft" });
    expect(await isWebsiteConnected(own)).toBe(false);
    await test.db.update(blogPosts).set({ status: "published" });

    await setOwnWebsiteInNetwork(false);
    expect(await isWebsiteConnected(own)).toBe(false);
    expect((await test.db.select().from(networkSites))[0].acceptingLinks).toBe(false);
  });

  it("gives a switch row for another website no effect", async () => {
    await approveOwnArticle(await article());
    const [imageStudio] = await test.db.select({ id: websites.id }).from(websites).where(and(eq(websites.domain, "imagestudio.com")));
    await test.db.insert(platformControls).values({ key: `own_blog_network:${imageStudio.id}`, enabled: true });
    expect(await isWebsiteConnected(imageStudio.id)).toBe(false);
  });

  it("gives a partner link in a posted article its address, so it is checked", async () => {
    const id = await article();
    const [request] = await test.db
      .insert(backlinkRequests)
      .values({ websiteId: other, targetUrl: "https://partner.example/guide" })
      .returning({ id: backlinkRequests.id });
    await test.db.insert(placements).values({ requestId: request.id, hostWebsiteId: own, articleId: id, status: "drafted", anchor: "partner guide" });
    await approveOwnArticle(id);
    expect((await test.db.select().from(placements))[0]).toMatchObject({ status: "published", liveUrl: `${siteUrl()}/blog/how-to-choose-a-topic` });
  });
});
