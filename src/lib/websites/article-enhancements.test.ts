import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The six article enhancements of Daniel's benchmark article (2026-11-30,
 * migration 0102) in Article Settings: their defaults, a save and a reload.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async (id: string) => {
    const db = state.db as TestDb["db"];
    const [site] = await db.select().from(websites).where(eq(websites.id, id));
    return { ok: true, context: { site, orgId: site.organizationId, userId: "user_1", access: "owner" } };
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));

import { NEW_SITE_DEFAULTS } from "./new-site-defaults";
import { saveArticleSettings } from "./article-settings";

let test: TestDb;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const read = async (websiteId: string) =>
  (
    await test.db
      .select({
        articleTldr: websites.articleTldr,
        articleGraphic: websites.articleGraphic,
        articleMap: websites.articleMap,
        articleContactCard: websites.articleContactCard,
        articleSources: websites.articleSources,
        articleRecommended: websites.articleRecommended,
      })
      .from(websites)
      .where(eq(websites.id, websiteId))
  )[0];

describe("article enhancements in Article Settings", () => {
  it("start with the TL;DR on and the rest off, for new websites too", async () => {
    const { websiteId } = await seedWebsite(test);
    expect(await read(websiteId)).toEqual({
      articleTldr: true,
      articleGraphic: false,
      articleMap: false,
      articleContactCard: false,
      articleSources: false,
      articleRecommended: false,
    });
    expect(NEW_SITE_DEFAULTS.articleTldr).toBe(true);
  });

  it("are saved and read back, and a save without them keeps them", async () => {
    const { websiteId } = await seedWebsite(test);
    const all = {
      articleTldr: false,
      articleGraphic: true,
      articleMap: true,
      articleContactCard: true,
      articleSources: true,
      articleRecommended: true,
    };
    expect(await saveArticleSettings(websiteId, all)).toEqual({ ok: true, data: null });
    expect(await read(websiteId)).toEqual(all);

    await saveArticleSettings(websiteId, { faqSection: false });
    expect(await read(websiteId)).toEqual(all);

    await saveArticleSettings(websiteId, { articleTldr: true, articleMap: false });
    expect(await read(websiteId)).toEqual({ ...all, articleTldr: true, articleMap: false });
  });
});
