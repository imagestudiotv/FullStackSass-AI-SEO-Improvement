import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

/**
 * The customer's site behind fetchPage, the one network seam: every request
 * is answered from `site` and recorded. Nothing leaves the process.
 */
const net = vi.hoisted(() => ({
  site: new Map<string, { status: number; headers?: Record<string, string>; body?: string } | "throw">(),
  requested: [] as string[],
}));
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async (url: string) => {
    net.requested.push(url);
    const answer = net.site.get(url);
    if (answer === "throw" || !answer) throw new Error("ETIMEDOUT");
    return new Response(answer.body ?? null, { status: answer.status, headers: answer.headers ?? {} });
  }),
}));

import { articles, integrations, publishLogs, sitePosts, websites } from "@/lib/db/schema";
import { siteScope } from "@/lib/articles/link-guard";
import { findVerifiedTargets } from "@/lib/articles/link-inventory";
import { freshenArticleLinks, liveArticleAddress, liveArticleUrl } from "./live-address";

/*
  The live test of 2026-11-29 on imagestudio.com: the article (and a Bluesky
  post) linked /renting-a-photo-studio-in-ny-costs-and-top-picks/, the address
  WordPress reported at delivery, built from the article's own slug. The post
  had since been renamed and moved to the site's Editorial type, and the old
  address answered 404. These are that case and its neighbours.
*/
const HTML = { "content-type": "text/html; charset=utf-8" };
const page = (title: string) => ({ status: 200, headers: HTML, body: `<html><head><title>${title}</title></head><body><h1>${title}</h1><p>Text.</p></body></html>` });
const GONE = { status: 404, headers: HTML, body: "<html><head><title>Page not found</title></head><body class=\"error404\"></body></html>" };

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
beforeEach(async () => {
  net.site.clear();
  net.requested.length = 0;
  await test.client.exec("delete from provider_cache");
});

async function published(options: { integrationKind?: string; remoteId?: string | null } = {}) {
  const f = await seedWebsite(test);
  const [site] = await test.db.select({ url: websites.url }).from(websites).where(eq(websites.id, f.websiteId));
  const origin = site.url;
  const stale = `${origin}/renting-a-photo-studio-in-ny-costs-and-top-picks/`;
  const moved = `${origin}/editorial/post/photo-studio-in-ny/`;
  const [article] = await test.db.insert(articles).values({
    websiteId: f.websiteId, title: "Renting a Photo Studio in NY: Costs and Top Picks", slug: "renting-a-photo-studio-in-ny-costs-and-top-picks",
    status: "published", publishedUrl: stale, firstLiveAt: new Date(),
  }).returning({ id: articles.id });
  let integrationId: string | null = null;
  if (options.integrationKind) {
    [{ id: integrationId }] = await test.db.insert(integrations).values({ websiteId: f.websiteId, kind: options.integrationKind, status: "connected" }).returning({ id: integrations.id });
  }
  await test.db.insert(publishLogs).values({
    articleId: article.id, integrationId, status: "published", remoteId: options.remoteId === undefined ? "123" : options.remoteId, remoteUrl: stale, remoteStatus: "publish",
  });
  const stored = async () => (await test.db.select({ url: articles.publishedUrl }).from(articles).where(eq(articles.id, article.id)))[0].url;
  return { ...f, origin, stale, moved, articleId: article.id, stored };
}

describe("the address an article is linked at", () => {
  it("keeps an address that still answers, without looking any further", async () => {
    const a = await published();
    net.site.set(a.stale, page("Renting a Photo Studio in NY"));
    expect(await liveArticleAddress(a.articleId)).toEqual({ status: "ok", url: a.stale });
    expect(net.requested).toEqual([a.stale]);
  });

  it("the 404 case: WordPress changed the slug and the type; finds the post by its id in the site's own post list", async () => {
    const a = await published();
    net.site.set(a.stale, GONE);
    net.site.set(a.moved, page("Photo studio in NY"));
    await test.db.insert(sitePosts).values({ websiteId: a.websiteId, postType: "custom_post", remoteId: 123, title: "Photo studio in NY", url: a.moved });
    expect(await liveArticleAddress(a.articleId)).toEqual({ status: "moved", url: a.moved, from: a.stale });
    expect(await a.stored()).toBe(a.moved);
    // Recorded: the next link goes straight to it.
    net.requested.length = 0;
    expect(await liveArticleUrl(a.articleId)).toBe(a.moved);
    expect(net.requested).toEqual([a.moved]);
  });

  it("the 404 case without a post list: asks WordPress for its post id, which redirects to the live address", async () => {
    const a = await published();
    net.site.set(a.stale, GONE);
    net.site.set(`${a.origin}/?p=123`, { status: 301, headers: { location: "/editorial/post/photo-studio-in-ny/" } });
    net.site.set(a.moved, page("Photo studio in NY"));
    expect(await liveArticleUrl(a.articleId)).toBe(a.moved);
    expect(await a.stored()).toBe(a.moved);
  });

  it("follows WordPress's own redirect from an edited slug, and records where it leads", async () => {
    const a = await published();
    net.site.set(a.stale, { status: 301, headers: { location: "/photo-studio-in-ny/" } });
    net.site.set(`${a.origin}/photo-studio-in-ny/`, page("Photo studio in NY"));
    expect(await liveArticleAddress(a.articleId)).toMatchObject({ status: "moved", url: `${a.origin}/photo-studio-in-ny/` });
    expect(await a.stored()).toBe(`${a.origin}/photo-studio-in-ny/`);
  });

  it("gives no link for a page that is gone and cannot be found again, and changes nothing", async () => {
    const a = await published();
    net.site.set(a.stale, GONE);
    net.site.set(`${a.origin}/?p=123`, { status: 301, headers: { location: "/" } });
    net.site.set(`${a.origin}/`, page("Image Studio"));
    expect(await liveArticleAddress(a.articleId)).toEqual({ status: "gone", url: null, from: a.stale });
    expect(await a.stored()).toBe(a.stale);
  });

  it("keeps the stored address when the site does not answer (nothing proves it gone)", async () => {
    const a = await published();
    net.site.set(a.stale, "throw");
    expect(await liveArticleAddress(a.articleId)).toEqual({ status: "unverified", url: a.stale });
    net.site.set(a.stale, { status: 503, headers: HTML, body: "busy" });
    expect(await liveArticleUrl(a.articleId)).toBe(a.stale);
  });

  it("does not ask a site that is not WordPress for a WordPress post id", async () => {
    const a = await published({ integrationKind: "ghost" });
    net.site.set(a.stale, GONE);
    expect(await liveArticleUrl(a.articleId)).toBeNull();
    expect(net.requested).toEqual([a.stale]);
  });

  it("an article never published has no address, as before", async () => {
    const f = await seedWebsite(test);
    const [article] = await test.db.insert(articles).values({ websiteId: f.websiteId, title: "Draft", status: "draft" }).returning({ id: articles.id });
    expect(await liveArticleAddress(article.id)).toEqual({ status: "none", url: null });
    expect(net.requested).toEqual([]);
  });
});

describe("a social post written before its article moved", () => {
  it("is posted with the live address, in its text and its link card", async () => {
    const a = await published();
    net.site.set(a.stale, GONE);
    net.site.set(`${a.origin}/?p=123`, { status: 301, headers: { location: "/editorial/post/photo-studio-in-ny/" } });
    net.site.set(a.moved, page("Photo studio in NY"));
    const fresh = await freshenArticleLinks(a.websiteId, { body: `Renting a studio in NY? Our guide: ${a.stale}`, link: a.stale });
    expect(fresh).toEqual({ body: `Renting a studio in NY? Our guide: ${a.moved}`, link: a.moved, changed: true });
  });

  it("is left exactly as written when its links still answer, or link nothing of ours", async () => {
    const a = await published();
    net.site.set(a.stale, page("Renting a Photo Studio in NY"));
    const post = { body: `Our guide: ${a.stale}`, link: null };
    expect(await freshenArticleLinks(a.websiteId, post)).toEqual({ ...post, changed: false });
    net.requested.length = 0;
    expect(await freshenArticleLinks(a.websiteId, { body: "No links at all.", link: null })).toMatchObject({ changed: false });
    expect(net.requested).toEqual([]);
  });
});

describe("an internal link to one of our own articles that moved", () => {
  it("links the post at its live address instead of dropping it", async () => {
    const a = await published();
    net.site.set(a.stale, GONE);
    net.site.set(`${a.origin}/?p=123`, { status: 301, headers: { location: "/editorial/post/photo-studio-in-ny/" } });
    net.site.set(a.moved, page("Photo studio in NY"));
    const [site] = await test.db.select({ url: websites.url, domain: websites.domain }).from(websites).where(eq(websites.id, a.websiteId));
    const targets = await findVerifiedTargets({
      websiteId: a.websiteId, scope: siteScope(site), sitemapUrl: null, subject: "renting a photo studio in NY costs", limit: 1,
    });
    expect(targets.map((target) => target.url)).toEqual([a.moved]);
    expect(await a.stored()).toBe(a.moved);
  });
});
