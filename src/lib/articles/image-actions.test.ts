import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, articleVersions, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/** A person changes an article's cover (image-actions.ts): its approval, and the file of the old one. */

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
vi.mock("@/lib/i18n/app-locale", () => ({ resolveAppLocale: async () => "en" }));
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => true, generateArticleImage: vi.fn() }));
const storage = vi.hoisted(() => ({ deleted: [] as string[] }));
vi.mock("@/lib/images/storage", () => ({
  ALLOWED_IMAGE_TYPES: [],
  MAX_IMAGE_BYTES: 1,
  isImageStorageConfigured: () => true,
  storeArticleImage: vi.fn(),
  deleteArticleImage: vi.fn(async (url: string) => void storage.deleted.push(url)),
  listWebsiteImages: vi.fn(),
}));

import { DEC18_SPENDING } from "@/lib/i18n/dec18-spending";
import { generateArticleImage } from "@/lib/images/generate";
import { ServicePausedError } from "@/lib/spending/services";
import { regenerateArticleImage, removeArticleImage, updateArticleImageAlt } from "./image-actions";
import { reviewHash, revisionToStore } from "./review";

const COVER = "https://cdn.example/article-images/cover.jpg";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => void (storage.deleted.length = 0));

async function approved(values: Partial<typeof articles.$inferInsert> = {}) {
  const { websiteId } = await seedWebsite(test);
  const fields = { title: "Platters", slug: "platters", metaDescription: null, bodyHtml: "<p>Text</p>", imageUrl: COVER, imageAlt: "A platter" };
  const [row] = await test.db.insert(articles).values({ websiteId, ...fields, status: "draft", reviewStatus: "approved", reviewApprovedHash: reviewHash(fields), ...values }).returning({ id: articles.id });
  return { websiteId, articleId: row.id, fields };
}
const statusOf = async (id: string) => (await test.db.select({ status: articles.reviewStatus }).from(articles).where(eq(articles.id, id)))[0].status;

describe("changing the cover of an approved article", () => {
  it.each([
    ["its alt text", (s: { websiteId: string; articleId: string }) => updateArticleImageAlt(s.websiteId, s.articleId, "Another text")],
    ["the picture", (s: { websiteId: string; articleId: string }) => removeArticleImage(s.websiteId, s.articleId)],
  ])("sends it back to review: %s", async (_case, change) => {
    const s = await approved();
    expect(await change(s)).toMatchObject({ ok: true });
    expect(await statusOf(s.articleId)).toBe("pending");
  });

  it("deletes the old file only when nothing shows it any more", async () => {
    const alone = await approved();
    await removeArticleImage(alone.websiteId, alone.articleId);
    expect(storage.deleted).toEqual([COVER]);

    storage.deleted.length = 0;
    // The approved revision the customer still reads and sends.
    const read = await approved();
    await test.db.update(articles).set({ approvedRevision: revisionToStore(read.fields, "approved") }).where(eq(articles.id, read.articleId));
    await removeArticleImage(read.websiteId, read.articleId);
    // An earlier version that can be restored.
    const version = await approved();
    await test.db.insert(articleVersions).values({ articleId: version.articleId, bodyHtml: "<p>Text</p>", fields: version.fields });
    await removeArticleImage(version.websiteId, version.articleId);
    // Another article of the website with the same picture.
    const shared = await approved();
    await test.db.insert(articles).values({ websiteId: shared.websiteId, title: "Copy", status: "draft", imageUrl: COVER });
    await removeArticleImage(shared.websiteId, shared.articleId);
    expect(storage.deleted).toEqual([]);
  });
});

describe("a new picture while the image service is paused", () => {
  it("answers with a short message, never the limit's own words", async () => {
    const s = await approved();
    vi.mocked(generateArticleImage).mockRejectedValueOnce(new ServicePausedError("openai", "limit", null));
    expect(await regenerateArticleImage(s.websiteId, s.articleId, "A bright room")).toEqual({ ok: false, error: DEC18_SPENDING.en.busy });
  });
});
