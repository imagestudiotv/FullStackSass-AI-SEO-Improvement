import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { inScope, type SiteScope } from "@/lib/articles/link-guard";
import { liveOnSiteSql } from "@/lib/articles/review";
import { articles, notifications, publicationDispatches, publishLogs, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The WordPress plugin saying that somebody published, unpublished or moved a
 * post RepGet delivered (plugin 1.11.0, client 16 Dec 2026): believed only
 * once the page itself shows it. Through the real route, on a real Postgres
 * engine; the website is simulated.
 */

const state = vi.hoisted(() => ({ db: null as unknown, websiteId: "" }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/plugin/keys", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/plugin/keys")>()),
  resolveIntegrationKey: vi.fn(async (key: string | null) => (key ? { keyId: "k", websiteId: state.websiteId, organizationId: "o", websiteDomain: "studio.test" } : null)),
}));
vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn(), createFunction: vi.fn() } }));
type FakePage = { body: string } | { location: string } | { down: true };
const web = vi.hoisted(() => ({ pages: {} as Record<string, unknown>, calls: [] as string[], during: null as null | (() => Promise<unknown>) }));
vi.mock("@/lib/articles/link-verify", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/articles/link-verify")>()),
  fetchWithinScope: async (url: string, scope: SiteScope) => {
    let current = url;
    for (let hop = 0; hop < 3; hop++) {
      if (!inScope(current, scope)) return { ok: false, status: "rejected", reason: "off the website" };
      web.calls.push(current);
      await web.during?.();
      const page = web.pages[current] as FakePage | undefined;
      if (!page) return { ok: false, status: "missing", reason: "404", httpStatus: 404 };
      if ("down" in page) return { ok: false, status: "unavailable", reason: "timeout" };
      if ("location" in page) {
        current = new URL(page.location, current).toString();
        continue;
      }
      return { ok: true, status: 200, finalUrl: current, contentType: "text/html", body: page.body, robotsTag: null };
    }
    return { ok: false, status: "unavailable", reason: "too many redirects" };
  },
}));

import { POST as published } from "@/app/api/plugin/published/route";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  web.pages = {};
  web.calls = [];
  web.during = null;
});

const ORIGIN = "https://studio.test";
const URL_ = `${ORIGIN}/stories/prices/`;
/** The post's own page, its title rewritten by its owner: only the post id says it is the article. */
const wpPost = (id: string, title = "What we charge") => ({
  body: `<html><head><title>${title}</title></head><body class="single single-story postid-${id}"><h1>${title}</h1><p>Text.</p></body></html>`,
});

async function scene(values: Partial<typeof articles.$inferInsert> = {}, remoteStatus = "draft") {
  const { websiteId } = await seedWebsite(test);
  await test.db.update(websites).set({ url: ORIGIN, domain: "studio.test" }).where(eq(websites.id, websiteId));
  state.websiteId = websiteId;
  const [article] = await test.db
    .insert(articles)
    .values({ websiteId, title: "Wedding photography prices in Rome", bodyHtml: "<p>Text.</p>", status: "draft", publishedUrl: URL_, ...values })
    .returning();
  const at = new Date(Date.now() - 86_400_000);
  const [dispatch] = await test.db
    .insert(publicationDispatches)
    .values({ articleId: article.id, websiteId, channel: "plugin", trigger: "plugin", revisionHash: "h", requestedStatus: "draft", status: "sent", remoteId: "40", remoteUrl: URL_, remoteStatus, claimedAt: at, completedAt: at })
    .returning();
  await test.db.insert(publishLogs).values({ articleId: article.id, dispatchId: dispatch.id, status: "published", remoteId: "40", remoteUrl: URL_, remoteStatus });
  return { websiteId, article };
}

async function report(articleId: string, body: Record<string, unknown>) {
  const response = await published(
    new NextRequest("https://app.test/api/plugin/published", {
      method: "POST",
      headers: { "x-integration-key": "seo_k" },
      body: JSON.stringify({ event: "status", articleId, remoteId: 40, url: URL_, status: "publish", ...body }),
    }),
  );
  return { code: response.status, ...((await response.json()) as { ok: boolean; recorded?: string }) };
}
async function read(articleId: string) {
  const [row] = await test.db
    .select({ live: liveOnSiteSql, status: articles.status, url: articles.publishedUrl, at: articles.firstLiveAt })
    .from(articles)
    .where(eq(articles.id, articleId));
  return row;
}

describe("a post RepGet delivered, published by somebody on the website", () => {
  it("is recorded as published once its page shows it, with no message to the customer who did it", async () => {
    const { article } = await scene();
    web.pages[URL_] = wpPost("40");
    expect(await report(article.id, {})).toEqual({ code: 200, ok: true, recorded: "published" });
    expect(await read(article.id)).toMatchObject({ live: true, status: "draft", url: URL_, at: expect.any(Date) });
    expect(await test.db.select().from(notifications)).toEqual([]);
    expect(await report(article.id, {})).toMatchObject({ recorded: "unchanged" });
  });

  it("is a hint only: a page that is not there, or another page, records nothing", async () => {
    const { article } = await scene();
    expect(await report(article.id, {})).toEqual({ code: 200, ok: true, recorded: "not_confirmed" });
    web.pages[URL_] = wpPost("41");
    expect(await report(article.id, {})).toMatchObject({ recorded: "not_confirmed" });
    // An address off the website is not even fetched.
    web.calls = [];
    expect(await report(article.id, { url: "https://elsewhere.test/prices/" })).toMatchObject({ recorded: "not_confirmed" });
    expect(web.calls).toEqual([]);
    expect((await read(article.id)).live).toBe(false);
  });

  it("takes a new address of a live article", async () => {
    const { article } = await scene({ firstLiveAt: new Date() });
    const moved = `${ORIGIN}/stories/what-we-charge/`;
    web.pages[moved] = wpPost("40");
    expect(await report(article.id, { url: moved })).toMatchObject({ recorded: "moved" });
    expect(await read(article.id)).toMatchObject({ live: true, url: moved });
  });

  it("ignores a post it did not deliver (a copy made on the site), another website's article and nonsense, without asking for a retry", async () => {
    const { article } = await scene();
    web.pages[URL_] = wpPost("40");
    expect(await report(article.id, { remoteId: 77 })).toEqual({ code: 200, ok: true, recorded: "unknown" });
    const other = await scene();
    state.websiteId = other.websiteId;
    expect(await report(article.id, {})).toMatchObject({ code: 200, recorded: "unknown" });
    expect(await report(randomUUID(), {})).toMatchObject({ code: 200, recorded: "unknown" });
    expect(await report("not-an-id", {})).toMatchObject({ code: 200, recorded: "unknown" });
    expect(web.calls).toEqual([]);
  });
});

describe("a live post taken back by its owner", () => {
  it("stops counting as published once its page is gone, whoever published it, and keeps its address", async () => {
    for (const [values, remoteStatus] of [[{ firstLiveAt: new Date() }, "draft"], [{ status: "published", firstLiveAt: new Date() }, "publish"]] as const) {
      const { article } = await scene(values, remoteStatus);
      expect((await read(article.id)).live).toBe(true);
      expect(await report(article.id, { status: "draft", url: null })).toMatchObject({ recorded: "unpublished" });
      expect(await read(article.id)).toEqual({ live: false, status: "draft", url: URL_, at: null });
      // And back again.
      web.pages[URL_] = wpPost("40");
      expect(await report(article.id, {})).toMatchObject({ recorded: "published" });
      expect((await read(article.id)).live).toBe(true);
      web.pages = {};
    }
  });

  it("stays published while the page is still there, or the website does not answer", async () => {
    const { article } = await scene({ firstLiveAt: new Date() });
    web.pages[URL_] = wpPost("40");
    expect(await report(article.id, { status: "trash", url: null })).toMatchObject({ recorded: "not_confirmed" });
    web.pages[URL_] = { down: true };
    expect(await report(article.id, { status: "trash", url: null })).toMatchObject({ recorded: "not_confirmed" });
    expect((await read(article.id)).live).toBe(true);
  });

  it("a draft that was never seen live has nothing to take back", async () => {
    const { article } = await scene();
    expect(await report(article.id, { status: "trash", url: null })).toMatchObject({ recorded: "unchanged" });
    expect(web.calls).toEqual([]);
  });
});

describe("two reports that cross", () => {
  it("the one that began looking first is not recorded over the newer one, and is asked again", async () => {
    const crossing: [Partial<typeof articles.$inferInsert>, { status?: string; url?: string | null }][] = [
      [{}, {}],
      [{ firstLiveAt: new Date() }, { status: "draft", url: null }],
      [{ firstLiveAt: new Date() }, { url: `${ORIGIN}/stories/moved/` }],
    ];
    for (const [values, body] of crossing) {
      const { article } = await scene(values);
      const before = await read(article.id);
      web.pages = body.url === null ? {} : { [URL_]: wpPost("40"), [`${ORIGIN}/stories/moved/`]: wpPost("40") };
      web.during = () => test.db.update(articles).set({ updatedAt: new Date(Date.now() + 1_000) }).where(eq(articles.id, article.id));
      expect(await report(article.id, body)).toMatchObject({ recorded: "not_confirmed" });
      expect(await read(article.id)).toEqual(before);
      web.during = null;
    }
  });
});

describe("older plugins", () => {
  it("send no event: their reports are handled as deliveries, as before", async () => {
    const { article } = await scene();
    const moved = `${ORIGIN}/editorial/prices/`;
    const response = await published(
      new NextRequest("https://app.test/api/plugin/published", {
        method: "POST",
        headers: { "x-integration-key": "seo_k" },
        body: JSON.stringify({ articleId: article.id, remoteId: 40, url: moved, error: null, status: "draft" }),
      }),
    );
    expect(await response.json()).toEqual({ ok: true, recorded: "moved" });
    expect(await read(article.id)).toMatchObject({ live: false, url: moved });
    expect(web.calls).toEqual([]);
  });
});
