import { eq } from "drizzle-orm";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articleIndexing, articles, publicationDispatches } from "@/lib/db/schema";
import { LIVE_LINK_COPY } from "@/lib/i18n/live-link";
import { LIVE_LINK_ERRORS } from "@/lib/indexing/live-link-errors";
import { LOCALES } from "@/lib/i18n/config";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * "Published it yourself? Paste the link" on an article's page (client,
 * 2026-12-08): offered on a delivered article not known to be live, to
 * editors; replaced by "Found it" once the article is live, until its Google
 * indexing line takes over; in every language.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/indexing/live-link-actions", () => ({ confirmPublishedLink: vi.fn() }));

import { ArticleLiveLink } from "./live-link";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  await test.client.exec("delete from article_indexing; delete from articles;");
});

async function draft(websiteId: string, over: Partial<typeof articles.$inferInsert> = {}) {
  const [row] = await test.db.insert(articles).values({ websiteId, title: "Wedding prices", status: "draft", bodyHtml: "<p>Text</p>", ...over }).returning();
  return row;
}

const render = async (props: { websiteId: string; articleId: string; canEdit?: boolean; locale?: (typeof LOCALES)[number] }) => {
  const element = await ArticleLiveLink({ domain: "shop.test", canEdit: true, locale: "en", ...props });
  return element ? renderToStaticMarkup(element) : "";
};

describe("Paste the link on an article's page", () => {
  it("offers the form on a delivered article not known to be live, with the website's domain", async () => {
    const { websiteId } = await seedWebsite(test);
    const article = await draft(websiteId);
    const html = await render({ websiteId, articleId: article.id });
    expect(html).toContain("Published it yourself? Paste the link");
    expect(html).toContain('placeholder="https://shop.test/your-article/"');
    expect(html).toContain("Check the link");
    expect(html).toContain('type="url"');
  });

  it("offers it again once a later delivery took the post offline", async () => {
    const { websiteId } = await seedWebsite(test);
    const article = await draft(websiteId, { publishedUrl: "https://shop.test/post/", firstLiveAt: new Date(Date.now() - 5 * 86_400_000) });
    expect(await render({ websiteId, articleId: article.id })).toBe("");
    const at = new Date();
    await test.db.insert(publicationDispatches).values({ articleId: article.id, websiteId, channel: "plugin", trigger: "plugin", revisionHash: "h", requestedStatus: "draft", status: "sent", remoteStatus: "draft", claimedAt: at, completedAt: at });
    expect(await render({ websiteId, articleId: article.id })).toContain("Check the link");
  });

  it("nothing for a viewer, an article being written or failed, or another website's article", async () => {
    const { websiteId } = await seedWebsite(test);
    const other = await seedWebsite(test);
    const article = await draft(websiteId);
    expect(await render({ websiteId, articleId: article.id, canEdit: false })).toBe("");
    expect(await render({ websiteId, articleId: (await draft(websiteId, { status: "generating" })).id })).toBe("");
    expect(await render({ websiteId, articleId: (await draft(websiteId, { status: "failed" })).id })).toBe("");
    expect(await render({ websiteId: other.websiteId, articleId: article.id })).toBe("");
  });

  it("once live: says where it was found, until the indexing line has something to say, for a day at most", async () => {
    const { websiteId } = await seedWebsite(test);
    const article = await draft(websiteId, { publishedUrl: "https://shop.test/wedding-prices/", firstLiveAt: new Date() });
    const html = await render({ websiteId, articleId: article.id });
    expect(html).toContain("Found it: the article is live at https://shop.test/wedding-prices/.");
    expect(html).toContain("It will be sent to Google for indexing within two hours.");
    expect(html).not.toContain("<form");

    await test.db.insert(articleIndexing).values({ articleId: article.id, websiteId, url: "https://shop.test/wedding-prices/", status: "queued" });
    expect(await render({ websiteId, articleId: article.id })).toBe("");

    await test.db.delete(articleIndexing);
    await test.db.update(articles).set({ firstLiveAt: new Date(Date.now() - 25 * 3_600_000) }).where(eq(articles.id, article.id));
    expect(await render({ websiteId, articleId: article.id })).toBe("");
  });

  it("a Free website is told indexing is in the paid plans", async () => {
    const { websiteId } = await seedWebsite(test, { status: null });
    const article = await draft(websiteId, { publishedUrl: "https://shop.test/wedding-prices/", firstLiveAt: new Date() });
    expect(await render({ websiteId, articleId: article.id })).toContain("included in the paid plans");
  });

  it("every language has every sentence", async () => {
    for (const locale of LOCALES) {
      const copy = LIVE_LINK_COPY[locale];
      for (const value of [copy.heading, copy.help, copy.label, copy.button, copy.checking, copy.success, copy.successIndexing, copy.successNoIndexing]) {
        expect(value.trim().length).toBeGreaterThan(3);
      }
      expect(copy.success).toContain("{url}");
      expect(copy.placeholder).toContain("{domain}");
      for (const code of LIVE_LINK_ERRORS) expect(copy.errors[code]?.length).toBeGreaterThan(10);
    }
    const { websiteId } = await seedWebsite(test);
    const article = await draft(websiteId);
    expect(await render({ websiteId, articleId: article.id, locale: "it" })).toContain("L’ha pubblicato Lei? Incolli il link");
  });
});
