import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { articles, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * "Half-price daily articles" in the generation job: which runs are batched
 * (decided once, in build-brief), and that a run that is not - the switch
 * off, a person's, a website's first - takes exactly the steps it took before.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/articles/blocks/banner-text", async (original) => ({ ...(await original<object>()), writeBannerWords: vi.fn(async () => null) }));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: async () => ({ format: "guide", minItems: null, basis: "keyword", results: 0 }),
}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const queue = vi.hoisted(() => ({ send: vi.fn(), createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) }));
vi.mock("@/inngest/client", () => ({ inngest: queue }));
const calls = vi.hoisted(() => ({ outline: vi.fn(), body: vi.fn() }));
vi.mock("@/lib/articles/generate", () => ({ generateOutline: calls.outline, generateBody: calls.body, sanitizeHtml: (s: string) => s, countWords: () => 10 }));
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => false, generateArticleImage: vi.fn() }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
import { generateArticle, queueArticleForCalendarItem } from "./generate-article";

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
afterAll(async () => { await test.client.close(); });
beforeEach(async () => {
  vi.resetAllMocks();
  queue.send.mockResolvedValue({ ids: ["test-event"] });
  calls.outline.mockResolvedValue({ sections: [{ heading: "Reader question", subheadings: [], points: ["Answer"] }], metaDescription: "Meta", faq: [] });
  calls.body.mockResolvedValue({ bodyHtml: "<h2>Reader question</h2><p>Answer to the reader's question.</p>", metaDescription: "Meta", slug: "test", wordCount: 10 });
  await test.db.delete(platformControls);
});

async function switchOn() {
  await test.db.insert(platformControls).values({ key: "batch_articles:all", enabled: true, updatedBy: "admin@example.com" });
}

/** A website, optionally with an article already written, and one queued article for a new topic. */
async function setup(options: { written: boolean; automatic: boolean }) {
  const f = await seedWebsite(test);
  await test.db.update(websites).set({ bodyImages: 0, internalLinkTarget: 0 }).where(eq(websites.id, f.websiteId));
  if (options.written) {
    await test.db.insert(articles).values({ websiteId: f.websiteId, title: "Written before", status: "draft", bodyHtml: "<p>Earlier article.</p>", createdAt: new Date(Date.now() - 86_400_000) });
  }
  const item = await seedCalendarItem(test, f.websiteId);
  const queued = await queueArticleForCalendarItem(f.websiteId, item, options.automatic ? { automatic: true } : {});
  if (!queued.ok) throw new Error(queued.error);
  const data = queue.send.mock.calls.at(-1)![0].data;
  const done = new Map<string, unknown>();
  const ids: string[] = [];
  const step = {
    run: async (id: string, fn: () => Promise<unknown>) => {
      ids.push(id);
      if (done.has(id)) return done.get(id);
      const value = await fn(); done.set(id, value); return value;
    },
    sleep: vi.fn(),
    waitForEvent: vi.fn(),
  };
  const run = () => (generateArticle as unknown as { handler: (context: unknown) => Promise<unknown> }).handler({
    event: { data, id: "test-run" }, step, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  });
  return { ...f, articleId: queued.articleId, data, run, ids, brief: () => done.get("build-brief") as { batched?: true }, step };
}

describe("which runs are batched", () => {
  it("the scheduler's article carries automatic in its event; a person's does not", async () => {
    expect((await setup({ written: true, automatic: true })).data).toMatchObject({ automatic: true });
    expect((await setup({ written: true, automatic: false })).data).not.toHaveProperty("automatic");
  });

  it("batched: the scheduler's, on a website the switch covers, after its first article", async () => {
    await switchOn();
    const f = await setup({ written: true, automatic: true });
    await f.run();
    expect(f.brief().batched).toBe(true);
    const [article] = await test.db.select().from(articles).where(eq(articles.id, f.articleId));
    expect(article.status).not.toBe("failed");
  });

  it.each([
    ["a person's article", { written: true, automatic: false }, true],
    ["the website's first article", { written: false, automatic: true }, true],
    ["the switch off", { written: true, automatic: true }, false],
  ] as const)("not batched: %s", async (_name, options, on) => {
    if (on) await switchOn();
    const f = await setup(options);
    await f.run();
    expect(f.brief()).not.toHaveProperty("batched");
  });
});

describe("a run that is not batched", () => {
  it("takes exactly the steps, and makes exactly the calls, of a run before this change", async () => {
    // Today's event (no `automatic`) and the scheduler's with the switch off.
    const before = await setup({ written: true, automatic: false });
    await before.run();
    const after = await setup({ written: true, automatic: true });
    await after.run();
    expect(after.ids).toEqual(before.ids);
    expect(after.ids.some((id) => id.includes(":batch"))).toBe(false);
    expect(after.step.sleep).not.toHaveBeenCalled();
    expect(calls.outline).toHaveBeenCalledTimes(2);
    // The title, the brand and the number of tables come from each article's own made-up id (article-shape.ts tableCount).
    const strip = (brief: object) => ({ ...brief, title: undefined, brandName: undefined, tableCount: undefined });
    expect(strip(calls.outline.mock.calls[1][0])).toEqual(strip(calls.outline.mock.calls[0][0]));
  }, 120_000);
});
