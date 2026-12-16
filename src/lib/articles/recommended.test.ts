import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { articles } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The "Recommended" list (Article Settings, Daniel's benchmark article):
 * only the website's own related articles that are published, at their live
 * address, never the article itself, a draft, a translation or another
 * website's article.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { recommendedArticles } from "./recommended";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

async function article(websiteId: string, values: { title: string; status?: string; publishedUrl?: string | null; translationOf?: string; firstLiveAt?: Date | null }) {
  const [row] = await test.db
    .insert(articles)
    .values({
      websiteId,
      title: values.title,
      status: values.status ?? "published",
      publishedUrl: values.publishedUrl ?? null,
      firstLiveAt: values.firstLiveAt === undefined ? new Date("2026-11-01T00:00:00Z") : values.firstLiveAt,
      ...(values.translationOf ? { translationOf: values.translationOf, languageCode: "it" } : {}),
    })
    .returning({ id: articles.id });
  return row.id;
}

describe("the Recommended list", () => {
  it("lists only the website's own related, published articles, most related first, at their live address", async () => {
    const { orgId, websiteId } = await seedWebsite(test);
    const origin = `https://${orgId}.example`;
    // A rewrite of an article already published: it is the best match on words, and still never listed.
    const current = await article(websiteId, { title: "Executive travel planning in Toronto" });
    const meeting = await article(websiteId, { title: "Business meeting transportation in Toronto", publishedUrl: `${origin}/business-meeting-transportation/` });
    const airport = await article(websiteId, { title: "Corporate airport transfers in Toronto: executive travel", publishedUrl: `${origin}/corporate-airport-transfers/` });
    const moved = await article(websiteId, { title: "Executive chauffeur service in Toronto", publishedUrl: `${origin}/old-address/` });
    // Delivered as a WordPress draft: an address, but no page behind it yet.
    await article(websiteId, { title: "Executive travel planning delivered as a draft", status: "draft", publishedUrl: `${origin}/executive-travel-draft/`, firstLiveAt: null });
    const gone = await article(websiteId, { title: "Executive travel checklist for Toronto", publishedUrl: `${origin}/gone/` });
    await article(websiteId, { title: "Executive travel planning draft", status: "draft" });
    await article(websiteId, { title: "Wedding flowers on a budget", publishedUrl: `${origin}/wedding-flowers/` });
    // Published by hand by the website's owner: listed like any other live article.
    await test.db.update(articles).set({ status: "draft", firstLiveAt: new Date() }).where(eq(articles.id, meeting));
    await article(websiteId, { title: "Pianificazione viaggi executive Toronto", publishedUrl: `${origin}/it/viaggi/`, translationOf: airport });
    // The article itself, published earlier (a rewrite), is never recommended to itself.
    await test.db.update(articles).set({ publishedUrl: `${origin}/executive-travel-planning/` }).where(eq(articles.id, current));

    const other = await seedWebsite(test);
    await article(other.websiteId, { title: "Executive travel planning in Toronto", publishedUrl: `https://${other.orgId}.example/executive-travel/` });

    const checked: string[] = [];
    const liveUrl = async (id: string) => {
      checked.push(id);
      if (id === moved) return `${origin}/chauffeurs/executive-chauffeur-service/`;
      if (id === gone) return null;
      return id === meeting ? `${origin}/business-meeting-transportation/` : `${origin}/corporate-airport-transfers/`;
    };
    const links = await recommendedArticles({ websiteId, articleId: current, subject: "Executive travel planning in Toronto executive travel planning" }, { liveUrl });

    expect(links).toEqual([
      { url: `${origin}/corporate-airport-transfers/`, title: "Corporate airport transfers in Toronto: executive travel" },
      { url: `${origin}/chauffeurs/executive-chauffeur-service/`, title: "Executive chauffeur service in Toronto" },
      { url: `${origin}/business-meeting-transportation/`, title: "Business meeting transportation in Toronto" },
    ]);
    expect(checked).not.toContain(current);
    expect(links.map((link) => link.url).join(" ")).not.toMatch(/gone|wedding|\/it\/|executive-travel-planning|draft/);
  });

  it("stops at four, and is empty when nothing related is published", async () => {
    const { orgId, websiteId } = await seedWebsite(test);
    const origin = `https://${orgId}.example`;
    const current = await article(websiteId, { title: "Wedding videography in Rome", status: "generating" });
    for (let n = 1; n <= 6; n++) await article(websiteId, { title: `Wedding videography tip ${n}`, publishedUrl: `${origin}/tip-${n}/` });
    const liveUrl = async (id: string) => (await test.db.query.articles.findFirst({ where: (a, { eq }) => eq(a.id, id) }))?.publishedUrl ?? null;

    expect(await recommendedArticles({ websiteId, articleId: current, subject: "Wedding videography in Rome" }, { liveUrl })).toHaveLength(4);
    expect(await recommendedArticles({ websiteId, articleId: current, subject: "Corporate tax filing" }, { liveUrl })).toEqual([]);
  });
});
