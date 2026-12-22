import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { blogPostReads, blogPosts, blogPostViews } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Views on the blog's posts (client, 22 Dec 2026): a person's view counts
 * once per post a day, a robot's never, an unpublished post's never, and the
 * /discover profiles' own count is left alone.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));

import { BLOG_CHROME, blogViewsLabel } from "@/lib/blog/locale";
import { blogViewTotal, blogViewTotals, readKey, recordBlogView } from "@/lib/blog/views";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
let n = 0;
async function post(status: "published" | "draft" = "published") {
  n += 1;
  const [row] = await test.db
    .insert(blogPosts)
    .values({ title: `Post ${n}`, slug: `post-${n}`, description: "d", category: "Guides", author: "RepGet Team", bodyHtml: "<p>x</p>", status, publishedAt: status === "published" ? new Date() : null })
    .returning({ id: blogPosts.id });
  return row.id;
}
const at = (iso: string) => new Date(iso);

describe("counting a view", () => {
  it("counts one visitor once per post a day, and again the next day", async () => {
    const id = await post();
    const visit = (visitor: string, now: string) => recordBlogView({ postId: id, visitor, userAgent: CHROME, now: at(now) });
    expect(await visit("203.0.113.7", "2026-12-22T09:00:00Z")).toBe(true);
    expect(await visit("203.0.113.7", "2026-12-22T18:00:00Z")).toBe(false);
    expect(await visit("198.51.100.4", "2026-12-22T18:00:00Z")).toBe(true);
    expect(await visit("203.0.113.7", "2026-12-23T08:00:00Z")).toBe(true);
    expect(await blogViewTotal(id)).toBe(3);
    const days = await test.db.select().from(blogPostReads).where(eq(blogPostReads.postId, id));
    expect(days.map((row) => [row.day, row.views]).sort()).toEqual([
      ["2026-12-22", 2],
      ["2026-12-23", 1],
    ]);
  });

  it("counts the same visitor on two posts once each", async () => {
    const [a, b] = [await post(), await post()];
    for (const id of [a, b]) expect(await recordBlogView({ postId: id, visitor: "203.0.113.9", userAgent: CHROME, now: at("2026-12-22T10:00:00Z") })).toBe(true);
    expect(await blogViewTotals([a, b])).toEqual(new Map([[a, 1], [b, 1]]));
  });

  it("never counts a robot, a request without a browser string, a draft or a post that does not exist", async () => {
    const id = await post();
    const draft = await post("draft");
    for (const userAgent of ["Googlebot/2.1 (+http://www.google.com/bot.html)", "facebookexternalhit/1.1", "Mozilla/5.0 HeadlessChrome/120", "curl/8.4.0", null, ""]) {
      expect(await recordBlogView({ postId: id, visitor: "203.0.113.1", userAgent, now: at("2026-12-22T10:00:00Z") }), String(userAgent)).toBe(false);
    }
    expect(await recordBlogView({ postId: draft, visitor: "203.0.113.1", userAgent: CHROME })).toBe(false);
    expect(await recordBlogView({ postId: "00000000-0000-4000-8000-000000000000", visitor: "203.0.113.1", userAgent: CHROME })).toBe(false);
    expect(await recordBlogView({ postId: "not-a-uuid", visitor: "203.0.113.1", userAgent: CHROME })).toBe(false);
    expect(await blogViewTotal(id)).toBe(0);
    expect(await blogViewTotal(draft)).toBe(0);
  });

  it("leaves the /discover profile views alone", async () => {
    const id = await post();
    await recordBlogView({ postId: id, visitor: "203.0.113.2", userAgent: CHROME });
    expect(await test.db.select().from(blogPostViews).where(eq(blogPostViews.postId, id))).toEqual([]);
  });

  it("stores no address: the day's key is a hash", () => {
    const key = readKey({ postId: "p", day: "2026-12-22", visitor: "203.0.113.7", userAgent: CHROME }, "secret");
    expect(key).toMatch(/^[0-9a-f]{40}$/);
    expect(key).not.toContain("203");
  });
});

describe("the views label", () => {
  it("is hidden while a post has none", () => {
    expect(blogViewsLabel(0, "en")).toBe("");
    expect(blogViewsLabel(-3, "en")).toBe("");
    expect(blogViewsLabel(Number.NaN, "en")).toBe("");
  });

  it("is compact, with the right plural, in every language", () => {
    expect(blogViewsLabel(1, "en")).toBe("1 view");
    expect(blogViewsLabel(37, "en")).toBe("37 views");
    expect(blogViewsLabel(1234, "en")).toBe("1.2K views");
    expect(blogViewsLabel(1, "de")).toBe("1 Aufruf");
    expect(blogViewsLabel(5, "fr")).toBe("5 vues");
    expect(blogViewsLabel(1, "ro")).toBe("1 vizualizare");
    expect(blogViewsLabel(3, "ro")).toBe("3 vizualizări");
    expect(blogViewsLabel(25, "ro")).toBe("25 de vizualizări");
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      expect(BLOG_CHROME[locale].views.other).toContain("{n}");
      expect(blogViewsLabel(2, locale)).toMatch(/^2 /);
    }
  });
});
