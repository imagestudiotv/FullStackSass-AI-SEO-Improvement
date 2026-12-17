import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { liveOnSiteSql } from "@/lib/articles/review";
import { adminAuditLog, articleIndexing, articles, backlinkRequests, placements, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Admin -> Articles -> "Mark as published" and its undo: the page decides, an
 * administrator may overrule a page that could not be read or recognised, and
 * undo puts back exactly what was changed.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const requireAdmin = vi.hoisted(() => vi.fn(async () => ({ email: "ops@repget.test" })));
vi.mock("@/lib/admin/guard", () => ({ requireAdmin }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
/** The page a fetch finds: its HTML, or a failure. */
const web = vi.hoisted(() => ({ page: null as null | { status: string } | { body: string } }));
vi.mock("@/lib/articles/link-verify", async (original) => ({
  ...(await original<typeof import("@/lib/articles/link-verify")>()),
  fetchWithinScope: async (url: string) =>
    web.page && "body" in web.page ? { ok: true, status: 200, finalUrl: url, body: web.page.body, robotsTag: null } : { ok: false, status: web.page?.status ?? "unavailable", reason: "test" },
}));

import { markArticlePublished, undoableMarks, undoMarkPublished } from "./mark-published";

const BODY = "<p>Prices start with the length of the day and the number of hours you want covered by the photographer.</p><h2>What changes the price</h2><p>Hours and travel.</p><h2>How to compare offers</h2><p>Ask for a full gallery.</p>";
const PAGE = `<html><head><title>Wedding photography prices</title></head><body><h1>Wedding photography prices</h1>${BODY}</body></html>`;

let test: TestDb;
let websiteId: string;
let origin: string;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  ({ websiteId } = await seedWebsite(test));
  [{ origin }] = await test.db.select({ origin: websites.url }).from(websites).where(eq(websites.id, websiteId));
});
beforeEach(async () => {
  await test.client.exec("delete from article_indexing; delete from placements; delete from backlink_requests; delete from articles; delete from admin_audit_log;");
  web.page = { body: PAGE };
});

const article = async (fields: Partial<typeof articles.$inferInsert> = {}) =>
  (await test.db.insert(articles).values({ websiteId, title: "Wedding photography prices", bodyHtml: BODY, status: "draft", ...fields }).returning({ id: articles.id }))[0].id;
const read = async (id: string) => (await test.db.select({ url: articles.publishedUrl, at: articles.firstLiveAt, status: articles.status, live: liveOnSiteSql }).from(articles).where(eq(articles.id, id)))[0];
const actions = async () => (await test.db.select({ action: adminAuditLog.action }).from(adminAuditLog).orderBy(adminAuditLog.createdAt)).map((row) => row.action);

describe("Mark as published", () => {
  it("records the article at the address the page confirms, with its links, and undo puts everything back", async () => {
    const id = await article();
    const [request] = await test.db.insert(backlinkRequests).values({ websiteId, targetUrl: "https://partner.example/a" }).returning({ id: backlinkRequests.id });
    await test.db.insert(placements).values({ requestId: request.id, hostWebsiteId: websiteId, articleId: id, status: "drafted" });

    const url = `${origin}/blog/prices`;
    expect(await markArticlePublished({ articleId: id, url: `${url}?utm_source=mail` })).toEqual({ ok: true, data: { url, byHand: false } });
    expect(await read(id)).toMatchObject({ url, live: true, status: "draft" });
    expect((await test.db.select().from(placements))[0]).toMatchObject({ status: "published", liveUrl: url });
    expect(await undoableMarks([id])).toEqual({ [id]: { url, byHand: false } });
    expect(await markArticlePublished({ articleId: id, url })).toMatchObject({ ok: false, error: expect.stringContaining("already") });

    await test.db.insert(articleIndexing).values({ articleId: id, websiteId, url });
    expect(await undoMarkPublished(id)).toEqual({ ok: true, data: { undone: true } });
    expect(await read(id)).toMatchObject({ url: null, at: null, live: false });
    expect((await test.db.select().from(placements))[0]).toMatchObject({ status: "drafted", liveUrl: null, publishedAt: null });
    expect(await test.db.select().from(articleIndexing)).toEqual([]);
    expect(await actions()).toEqual(["article.marked_published", "article.marked_unpublished"]);
    expect(await undoMarkPublished(id)).toMatchObject({ ok: false });
  });

  it("asks before taking an administrator's word for a page it could not read", async () => {
    const id = await article();
    web.page = { status: "unavailable" };
    const url = `${origin}/blog/prices`;
    expect(await markArticlePublished({ articleId: id, url })).toMatchObject({ ok: false, canConfirm: true });
    expect((await read(id)).live).toBe(false);
    expect(await markArticlePublished({ articleId: id, url, confirmedByHand: true })).toEqual({ ok: true, data: { url, byHand: true } });
    expect((await test.db.select().from(adminAuditLog))[0].summary).toContain("confirmed by hand");
  });

  it("offers the same for a page it read and did not recognise", async () => {
    const id = await article();
    web.page = { body: "<html><body><h1>Our summer menu</h1><p>Soup and salad every day of the week.</p></body></html>" };
    expect(await markArticlePublished({ articleId: id, url: `${origin}/menu` })).toMatchObject({ ok: false, canConfirm: true });
  });

  it("never takes an administrator's word for another website, the home page, a preview or a missing page", async () => {
    const id = await article();
    web.page = { status: "unavailable" };
    for (const url of ["https://somewhere-else.example/blog/prices", origin, `${origin}/?p=4&preview=true`, "not a link", "javascript:alert(1)"]) {
      expect(await markArticlePublished({ articleId: id, url, confirmedByHand: true }), url).toMatchObject({ ok: false, canConfirm: false });
    }
    web.page = { status: "missing" };
    expect(await markArticlePublished({ articleId: id, url: `${origin}/gone`, confirmedByHand: true })).toMatchObject({ ok: false, canConfirm: false });
    expect((await read(id)).live).toBe(false);
    expect(await actions()).toEqual([]);
  });

  it("refuses an article without a finished text, and anyone who is not an administrator", async () => {
    expect(await markArticlePublished({ articleId: await article({ status: "failed" }), url: `${origin}/a` })).toMatchObject({ ok: false });
    requireAdmin.mockRejectedValueOnce(new Error("not an administrator"));
    await expect(markArticlePublished({ articleId: await article(), url: `${origin}/a` })).rejects.toThrow("not an administrator");
  });

  it("is not undone once something newer was recorded, nor when the customer confirmed it", async () => {
    const id = await article();
    await markArticlePublished({ articleId: id, url: `${origin}/blog/prices` });
    await test.db.update(articles).set({ publishedUrl: `${origin}/new-place` }).where(eq(articles.id, id));
    expect(await undoableMarks([id])).toEqual({});
    expect(await undoMarkPublished(id)).toMatchObject({ ok: false });
    expect((await read(id)).live).toBe(true);
    const theirs = await article({ publishedUrl: `${origin}/theirs`, firstLiveAt: new Date() });
    expect(await undoMarkPublished(theirs)).toMatchObject({ ok: false });
    expect((await read(theirs)).live).toBe(true);
  });
});
