import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, pages, platformControls, providerCache, sitePosts, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * What a website already covers, from its own blog (in its main language) and
 * from what RepGet wrote for it (client, 2026-10-20).
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { GUARD_ALL_KEY } from "@/lib/articles/article-guard";
import { coveredTopics, isCovered } from "./covered";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  await test.client.exec("delete from site_posts; delete from articles;");
});

describe("what a website covers", () => {
  it("is its own blog in its main language, and every article RepGet wrote for it but a failed one", async () => {
    const { websiteId } = await seedWebsite(test);
    await test.db.update(websites).set({ siteLanguages: ["en", "it"] }).where(eq(websites.id, websiteId));
    await test.db.insert(sitePosts).values([
      { websiteId, postType: "custom_post", remoteId: 1, title: "Lake Como Wedding Photography: Venues, Light and Timing", url: "https://studio.test/editorial/post/lake-como/", language: "en" },
      { websiteId, postType: "custom_post", remoteId: 2, title: "Fotografo di matrimonio sul lago di Como", url: "https://studio.test/it/editorial/post/lago-como/", language: "it" },
    ]);
    await test.db.insert(articles).values([
      { websiteId, title: "Building a Music Video Production Crew: Key Roles", targetKeyword: "music video production crew", status: "published" },
      { websiteId, title: "Failed attempt", targetKeyword: "wedding film cost", status: "failed" },
    ]);

    const covered = await coveredTopics(websiteId);
    expect(covered.siteTitles).toEqual(["Lake Como Wedding Photography: Venues, Light and Timing"]);
    expect(covered.writtenKeywords).toEqual(["music video production crew"]);
    expect(isCovered("lake como wedding photographer", covered)).toBe(true);
    expect(isCovered("music video production crews", covered)).toBe(true);
    // A failure covers nothing: it can be planned again.
    expect(isCovered("wedding film cost", covered)).toBe(false);
  });

  it("is, without a WordPress list and on the safer rules, the articles among the pages RepGet read", async () => {
    const { websiteId } = await seedWebsite(test);
    await test.db.insert(pages).values([
      { websiteId, url: "https://shop.example/blog/green-tea-storage", title: "Green Tea Storage | Shop", statusCode: 200 },
      { websiteId, url: "https://shop.example/blog/gone", title: "Gone for Good", statusCode: 404 },
      { websiteId, url: "https://shop.example/tea-tasting-dublin", title: "Tea Tasting Dublin", statusCode: 200 },
    ]);
    const verdict = (url: string, title: string) => ({ url, status: "ok", finalUrl: url, httpStatus: 200, title, isHtml: true });
    await test.db.insert(providerCache).values(
      [verdict("https://shop.example/blog/green-tea-storage/", "Green Tea Storage"), verdict("https://shop.example/news/matcha-whisk-care", "Matcha Whisk Care")].map((response, index) => ({
        provider: "internal-link", endpoint: websiteId, paramsHash: `${websiteId}:${index}`, response, expiresAt: new Date(Date.now() + 3_600_000),
      })),
    );
    expect((await coveredTopics(websiteId)).siteTitles).toEqual([]);

    await test.db.insert(platformControls).values({ key: GUARD_ALL_KEY, enabled: true });
    const covered = await coveredTopics(websiteId);
    expect(covered.siteTitles).toEqual(["Green Tea Storage", "Matcha Whisk Care"]);
    // A page that sells it does not cover it.
    expect(isCovered("tea tasting dublin", covered)).toBe(false);
    await test.db.delete(platformControls);
  });
});
