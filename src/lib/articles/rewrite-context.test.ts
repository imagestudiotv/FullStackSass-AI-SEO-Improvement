import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { articles, articleVersions, gscPageMetrics, searchImportCoverage } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import { reviewHash } from "./review";
import { keepCurrentText, rewriteContextFor, saveDecision } from "./rewrite-context";

let test: TestDb;
let websiteId: string;
const RUN = "article-generate:run-1";
const URL = "https://shop.example/platters";
const GENERATED = "<p>RepGet wrote this paragraph about platters.</p>";
const written = { title: "Platters", slug: "platters", metaDescription: "New", bodyHtml: "<p>The new text.</p>", imageUrl: null, imageAlt: null };

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  const seeded = await seedWebsite(test);
  websiteId = seeded.websiteId;
}, 120_000);

async function article(fields: Partial<typeof articles.$inferInsert> = {}) {
  const [row] = await test.db
    .insert(articles)
    .values({ websiteId, title: "Platters", slug: "platters", bodyHtml: "<p>A person wrote this paragraph about platters.</p>", status: "generating", ...fields })
    .returning();
  return row!;
}
const tx = () => test.db as unknown as Executor;

describe("rewriteContextFor", () => {
  it("compares with RepGet's own last save, never with an unused one, and adds only measured figures", async () => {
    const row = await article({ publishedUrl: URL });
    await test.db.insert(articleVersions).values([
      { articleId: row.id, bodyHtml: GENERATED, generationRun: "article-generate:run-0", createdAt: new Date("2026-12-01") },
      { articleId: row.id, bodyHtml: "<p>Never used.</p>", generationRun: "article-generate:run-x:kept", createdAt: new Date("2026-12-02") },
    ]);
    const now = new Date("2026-12-12T12:00:00Z");
    const before = await rewriteContextFor(row.id, "refresh", now);
    expect(before?.context).toMatchObject({
      mode: "refresh", live: { url: URL, everLive: true }, performance: null,
      edits: { known: true, added: ["A person wrote this paragraph about platters."], removed: ["RepGet wrote this paragraph about platters."], metaEdited: null },
    });

    const day = (back: number) => new Date(Date.UTC(2026, 11, 10 - back)).toISOString().slice(0, 10);
    await test.db.insert(gscPageMetrics).values([
      // Reported with the slash the site serves.
      { websiteId, date: day(0), pageUrl: `${URL}/`, clicks: 2, impressions: 50, position: 9 },
      { websiteId, date: day(40), pageUrl: `${URL}/`, clicks: 20, impressions: 90, position: 4 },
    ]);
    await test.db.insert(searchImportCoverage).values({ websiteId, startDate: day(90), endDate: day(0) });
    expect((await rewriteContextFor(row.id, "refresh", now))?.context.performance).toMatchObject({ clicksBefore: 20, clicksAfter: 2, positionBefore: 4, positionAfter: 9 });
  });

  it("is null for an article with no text yet", async () => {
    expect(await rewriteContextFor((await article({ bodyHtml: null })).id, "rewrite")).toBeNull();
  });
});

describe("saveDecision", () => {
  it.each([
    ["untouched", null, { save: "write" }],
    ["edited", { bodyHtml: "<p>Edited meanwhile.</p>" }, { save: "keep", reason: "edited" }],
    ["a picture changed", { imageUrl: "https://cdn.example/new.jpg" }, { save: "keep", reason: "edited" }],
    ["approved", "approve", { save: "keep", reason: "approved" }],
    ["deleted", "delete", { save: "gone" }],
  ] as const)("%s", async (_name, change, decision) => {
    const row = await article();
    const { base } = (await rewriteContextFor(row.id, "rewrite"))!;
    if (change === "delete") await test.db.delete(articles).where(eq(articles.id, row.id));
    else if (change === "approve") await test.db.update(articles).set({ reviewStatus: "approved", reviewApprovedHash: reviewHash(row), reviewApprovedAt: new Date() }).where(eq(articles.id, row.id));
    else if (change) await test.db.update(articles).set(change).where(eq(articles.id, row.id));
    expect(await saveDecision(tx(), { articleId: row.id, base, run: RUN })).toEqual(decision);
  });

  it("writes over an article approved before the run, whose research approval the run itself cleared", async () => {
    const row = await article();
    const hash = reviewHash(row);
    const at = new Date("2026-12-10T10:00:00Z");
    await test.db.update(articles)
      .set({ reviewStatus: "approved", reviewApprovedHash: hash, reviewApprovedAt: at, researchApprovedHash: hash, researchApprovedAt: at })
      .where(eq(articles.id, row.id));
    const { base } = (await rewriteContextFor(row.id, "rewrite"))!;
    const decide = () => saveDecision(tx(), { articleId: row.id, base, run: RUN });
    await test.db.update(articles).set({ researchApprovedHash: null, researchApprovedAt: null, researchApprovedBy: null }).where(eq(articles.id, row.id));
    expect(await decide()).toEqual({ save: "write" });
    // Approved again while the run was writing: that one counts.
    await test.db.update(articles).set({ researchApprovedHash: hash, researchApprovedAt: new Date("2026-12-16T10:00:00Z") }).where(eq(articles.id, row.id));
    expect(await decide()).toEqual({ save: "keep", reason: "approved" });
  });

  it("leaves an approved article's text, approval and status as they were", async () => {
    const row = await article();
    const { base } = (await rewriteContextFor(row.id, "refresh"))!;
    const approval = { reviewStatus: "approved", reviewApprovedHash: reviewHash(row), reviewApprovedAt: new Date("2026-12-16T10:00:00Z"), reviewApprovedBy: "team@repget.example" };
    await test.db.update(articles).set(approval).where(eq(articles.id, row.id));
    expect(await saveDecision(tx(), { articleId: row.id, base, run: RUN })).toEqual({ save: "keep", reason: "approved" });
    await keepCurrentText(tx(), { articleId: row.id, run: RUN, written, previousStatus: "draft" });
    const [after] = await test.db.select().from(articles).where(eq(articles.id, row.id));
    expect(after).toMatchObject({ ...approval, status: "draft", reviewVersion: row.reviewVersion });
    // The approval still covers exactly the text that stands.
    expect(reviewHash(after!)).toBe(approval.reviewApprovedHash);
  });

  it("keeps the person's text and status, stores the run's own, and a repeated save does nothing", async () => {
    const row = await article();
    const { base } = (await rewriteContextFor(row.id, "rewrite"))!;
    await test.db.update(articles).set({ bodyHtml: "<p>Mine.</p>" }).where(eq(articles.id, row.id));
    await keepCurrentText(tx(), { articleId: row.id, run: RUN, written, previousStatus: "published" });
    const [after] = await test.db.select().from(articles).where(eq(articles.id, row.id));
    expect(after).toMatchObject({ bodyHtml: "<p>Mine.</p>", status: "published", slug: "platters" });
    const versions = await test.db.select().from(articleVersions).where(eq(articleVersions.articleId, row.id));
    expect(versions).toHaveLength(1);
    expect(versions[0]).toMatchObject({ bodyHtml: written.bodyHtml, fields: { metaDescription: "New" } });
    expect(await saveDecision(tx(), { articleId: row.id, base, run: RUN })).toEqual({ save: "done", kept: true });
  });
});
