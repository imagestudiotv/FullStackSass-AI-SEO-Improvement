import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, blogAutopilotRuns, blogPosts, gscPageMetrics, jobOutbox, websites } from "@/lib/db/schema";
import { message, planReply } from "@/test/blog-autopilot";
import { ANSWER, articleBody, sentence } from "@/test/blog-writer-v2";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Admin -> Blog -> Rewrite posts (Daniel, 2026-12-12), from the batch an
 * administrator starts to the posts it changes, on a real (in-process)
 * database with the model mocked: each post keeps its address, language,
 * publish date and translations; only an English rewrite that passed goes on
 * the post by itself (when asked), the rest wait; the old text comes back in
 * one click; the cost cap and Stop hold; a post that keeps failing is marked
 * and the batch goes on.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
const inngestMock = vi.hoisted(() => ({
  send: vi.fn(),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
const ai = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("@/lib/ai/client", () => ({
  anthropic: { messages: { stream: ai.stream } },
  MODELS: { EXTRACTION: "claude-haiku-4-5", GENERATION: "claude-sonnet-5", BLOG: "claude-sonnet-5", BLOG_TRANSLATION: "claude-haiku-5-5" },
  isAiConfigured: () => true,
}));
const indexNow = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock("@/lib/indexnow", () => ({ notifyIndexNow: indexNow.notify }));

import { applyRewrite, discardRewrite, listRewrites, qualityByPost, restoreRewrite, rewriteSource, saveRewrite, searchConsoleRows, startRewriteBatch, stopRewriteBatch } from "@/lib/blog/rewrite/store";
import type { BlogPostInput } from "@/lib/blog/post-fields";
import { checkBlogQuality } from "@/lib/blog/writer-v2/quality-check";

import { blogRewriteBatch } from "./blog-rewrite";

type Handler = (input: unknown) => Promise<unknown>;
type Job = { config: { onFailure: Handler; concurrency: unknown; triggers: unknown; retries: number }; handler: Handler };
const job = blogRewriteBatch as unknown as Job;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const ADMIN = "admin@repget.test";

let test: TestDb;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  await test.db.delete(blogAutopilotRuns);
  await test.db.delete(blogPosts);
  await test.db.delete(jobOutbox);
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: ["evt"] });
  ai.stream.mockReset();
  ai.stream.mockImplementation(() => {
    throw new Error("an unexpected model call: queue its answer with modelWrites");
  });
  indexNow.notify.mockReset();
});

/** Inngest-style memoisation: a finished step replays its stored (JSON) result. */
function memoisedStep() {
  const done = new Map<string, unknown>();
  const ran: string[] = [];
  return {
    ran,
    run: async (id: string, fn: () => unknown) => {
      if (done.has(id)) return done.get(id);
      ran.push(id);
      const result = JSON.parse(JSON.stringify((await fn()) ?? null));
      done.set(id, result);
      return result;
    },
  };
}
const invoke = (batchId: string, step: unknown, attempt = 0) => job.handler({ event: { data: { batchId } }, step, logger, attempt, maxAttempts: 3 });

function modelWrites(...replies: unknown[]) {
  for (const reply of replies) ai.stream.mockImplementationOnce(() => ({ finalMessage: async () => reply }));
}

const HEADINGS = Array.from({ length: 7 }, (_, index) => `Section ${index + 1} heading h${index + 1}x`);
/** The new writer's plan: a narrow how-to (about 1,300 words), 7 sections, 2 FAQ questions. */
const planV2 = (overrides: Record<string, unknown> = {}) =>
  message(
    planReply({
      searchIntent: "informational",
      format: "how_to",
      scope: "narrow",
      title: "A title the rewrite must not use",
      slug: "a-new-address",
      sections: HEADINGS.map((heading) => ({ heading, covers: "What it covers.", subheadings: [], table: "", links: [] })),
      pictures: [],
      faqQuestions: ["How long does local SEO take for a plumber?", "Do plumbers need a website for local SEO?"],
      ...overrides,
    }),
  );
const FAQS = [
  { question: "How long does local SEO take for a plumber?", answer: "<p>Most plumbers see more calls within two or three months.</p>" },
  { question: "Do plumbers need a website for local SEO?", answer: "<p>A simple site with a page per service helps Google and customers.</p>" },
];
/** A body that passes every rule of the check. */
const bodyV2 = (opening?: string) => message({ bodyHtml: articleBody(opening ? { opening } : {}), faqs: FAQS });

const OLD_BODY = `<p>Someone's pipe bursts at 7pm.</p><h2>Old section</h2><p>${"Old words here. ".repeat(40)}</p><img src="https://storage.example/blog/diagram.webp" alt="A diagram"><h2>The bottom line</h2><p>Old ending.</p>`;
const PUBLISHED_AT = new Date("2026-10-01T08:00:00Z");
const REVISED_AT = new Date("2026-11-01T08:00:00Z");

async function seedPosts() {
  const [en] = await test.db
    .insert(blogPosts)
    .values({
      slug: "local-seo-for-plumbers",
      title: "Local SEO for Plumbers: How to Get Found by Nearby Customers",
      seoTitle: "Local SEO for Plumbers: A Practical Guide",
      primaryKeyword: "local SEO for plumbers",
      description: "The old description of the post, long and written in the old house style for search results.",
      category: "Playbooks",
      author: "Dumitru Culiuc",
      shortAnswer: "The old short answer.",
      tldr: ["Old point one.", "Old point two.", "Old point three."],
      bodyHtml: OLD_BODY,
      faqs: [{ question: "Old question?", answer: "<p>Old answer.</p>" }],
      status: "published",
      publishedAt: PUBLISHED_AT,
      revisedAt: REVISED_AT,
      locale: "en",
      version: 3,
    })
    .returning();
  const [it] = await test.db
    .insert(blogPosts)
    .values({
      slug: "seo-locale-idraulici",
      title: "SEO locale per idraulici: come farsi trovare dai clienti vicini",
      primaryKeyword: "SEO locale per idraulici",
      description: "La vecchia descrizione dell'articolo, lunga e nello stile di prima.",
      category: "Playbooks",
      author: "Dumitru Culiuc",
      shortAnswer: "La vecchia risposta breve.",
      bodyHtml: "<p>Vecchio testo.</p><h2>Vecchia sezione</h2><p>Parole vecchie.</p>",
      status: "published",
      publishedAt: PUBLISHED_AT,
      locale: "it",
      translationOf: en.id,
    })
    .returning();
  return { en, it };
}

const batchRow = async (batchId: string) => (await test.db.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, batchId)))[0];
const postRow = async (id: string) => (await test.db.select().from(blogPosts).where(eq(blogPosts.id, id)))[0];

describe("the rewrite job", () => {
  it("runs one batch at a time, only on the administrator's event", () => {
    expect(job.config.concurrency).toEqual({ limit: 1 });
    expect(job.config.triggers).toEqual([{ event: "blog/rewrite.batch" }]);
  });

  it("rewrites each post at its address and language; only the English one that passed goes on the post, the rest wait", async () => {
    const { en, it: italian } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id, italian.id], publishWhenPasses: true, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    // The job is recorded with the batch and sent.
    expect(inngestMock.send).toHaveBeenCalledWith(expect.objectContaining({ name: "blog/rewrite.batch", data: { batchId } }));

    modelWrites(
      // English: plan and body; it passes the check first time.
      planV2(),
      bodyV2(),
      // Italian: its opening does not name its keyword, so the check fails and ONE targeted fix rewrites only the opening.
      planV2(),
      bodyV2(`<p>Plumbing firms win calls when nearby homeowners find them first. ${sentence()}</p>`),
      message({ bodyHtml: "", blocks: [{ index: 0, html: "<p>La SEO locale per idraulici serve a farsi trovare da chi cerca un idraulico in zona.</p>" }], shortAnswer: "", faqsChanged: false, faqs: [] }),
    );
    const step = memoisedStep();
    expect(await invoke(batchId, step)).toEqual({ rewritten: 2 });
    expect(step.ran).toEqual(["load-batch", "gate-1", "read-1", "plan-1", "body-1", "check-1", "save-1", "gate-2", "read-2", "plan-2", "body-2", "check-2", "fix-2", "save-2", "finish-batch"]);
    expect(ai.stream).toHaveBeenCalledTimes(5);
    // The Italian post is written in Italian.
    expect(JSON.stringify(ai.stream.mock.calls[2][0])).toContain("Italian");

    // English: the new text, at the same row, address, language, title, author and publish date; pictures carried over; "Updated" now.
    const enAfter = await postRow(en.id);
    expect(enAfter).toMatchObject({
      slug: "local-seo-for-plumbers",
      locale: "en",
      title: en.title,
      seoTitle: en.seoTitle,
      primaryKeyword: "local SEO for plumbers",
      category: "Playbooks",
      author: "Dumitru Culiuc",
      status: "published",
      publishedAt: PUBLISHED_AT,
      version: 4,
      updatedBy: ADMIN,
    });
    expect(enAfter.bodyHtml).toContain(ANSWER);
    expect(enAfter.bodyHtml).not.toContain("Old words here");
    expect(enAfter.bodyHtml).toContain('src="https://storage.example/blog/diagram.webp"');
    expect(enAfter.faqs).toHaveLength(2);
    expect(enAfter.revisedAt?.getTime()).toBeGreaterThan(REVISED_AT.getTime());
    expect(indexNow.notify).toHaveBeenCalledWith(["/blog/local-seo-for-plumbers"]);

    // Italian: passed after the fix, but another language always waits for a person. The live post is unchanged.
    const itAfter = await postRow(italian.id);
    expect(itAfter).toMatchObject({ bodyHtml: italian.bodyHtml, version: italian.version, translationOf: en.id, locale: "it", slug: "seo-locale-idraulici" });

    const batch = await batchRow(batchId);
    expect(batch.status).toBe("done");
    const items = (batch.detail as { items: { postId: string; status: string; applied: boolean; passed: boolean; costUsd: number }[] }).items;
    expect(items.map((item) => [item.status, item.passed, item.applied])).toEqual([
      ["done", true, true],
      ["done", true, false],
    ]);
    expect(items[0].costUsd).toBeGreaterThan(0);
    expect(Object.keys((batch.detail as { costs: Record<string, number> }).costs)).toEqual(expect.arrayContaining(["1-plan", "1-body", "2-plan", "2-body", "2-fix"]));

    const rewrites = await listRewrites();
    const enRewrite = rewrites.find((row) => row.postId === en.id);
    const itRewrite = rewrites.find((row) => row.postId === italian.id);
    expect(enRewrite).toMatchObject({ state: "applied", locale: "en", slug: "local-seo-for-plumbers", editedSince: false });
    expect(enRewrite?.quality?.passed).toBe(true);
    expect(itRewrite).toMatchObject({ state: "pending", locale: "it", editedSince: false });
    // The badge says it was fixed once: the first check failed on the direct answer.
    expect(itRewrite?.quality?.firstPass?.issues.map((issue) => issue.rule)).toEqual(["direct_answer"]);
    expect(itRewrite?.quality?.passed).toBe(true);

    // The badge in Admin -> Blog: the applied rewrite's check, not the waiting one's.
    const badges = await qualityByPost([en.id, italian.id]);
    expect(badges.get(en.id)?.source).toBe("rewrite");
    expect(badges.has(italian.id)).toBe(false);

    // Every change is in the activity log.
    const actions = (await test.db.select({ action: adminAuditLog.action }).from(adminAuditLog)).map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining(["blog.rewrite_started", "blog.rewrite_applied"]));
  });

  it("puts the old text back in one click, with its Updated date, and refuses to apply over later edits", async () => {
    const { en, it: italian } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id, italian.id], publishWhenPasses: false, costCapUsd: 25, source: "search-console", requestedBy: ADMIN });
    modelWrites(planV2(), bodyV2(), planV2(), bodyV2("<p>SEO locale per idraulici: farsi trovare da chi cerca un idraulico in zona.</p>"));
    await invoke(batchId, memoisedStep());

    // Without "publish when the check passes", nothing changed yet.
    expect((await postRow(en.id)).bodyHtml).toBe(OLD_BODY);
    const [enRewrite, itRewrite] = [en.id, italian.id].map((postId) => listRewrites().then((rows) => rows.find((row) => row.postId === postId)!));

    // Apply, then restore: the old text and the old "Updated" date come back; the address never moved.
    await applyRewrite((await enRewrite).id, ADMIN);
    expect((await postRow(en.id)).bodyHtml).toContain(ANSWER);
    expect(await restoreRewrite((await enRewrite).id, ADMIN)).toEqual({ restored: true });
    const restored = await postRow(en.id);
    expect(restored).toMatchObject({ bodyHtml: OLD_BODY, shortAnswer: "The old short answer.", revisedAt: REVISED_AT, slug: "local-seo-for-plumbers", publishedAt: PUBLISHED_AT, version: 5 });
    expect(restored.faqs).toEqual([{ question: "Old question?", answer: "<p>Old answer.</p>" }]);
    await expect(restoreRewrite((await enRewrite).id, ADMIN)).rejects.toThrow("already back");

    // A post edited after its rewrite was written: applying would lose the edit.
    await test.db.update(blogPosts).set({ version: italian.version + 1 }).where(eq(blogPosts.id, italian.id));
    await expect(applyRewrite((await itRewrite).id, ADMIN)).rejects.toThrow("edited after this rewrite was written");
    await discardRewrite((await itRewrite).id, ADMIN);
    expect((await listRewrites()).find((row) => row.postId === italian.id)?.state).toBe("discarded");
  });

  it("asks before a restore that would undo edits made after the rewrite went on", async () => {
    const { en } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id], publishWhenPasses: true, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    modelWrites(planV2(), bodyV2());
    await invoke(batchId, memoisedStep());
    const [rewrite] = await listRewrites();
    expect(rewrite.state).toBe("applied");

    await test.db.update(blogPosts).set({ title: "Edited by hand", version: 5 }).where(eq(blogPosts.id, en.id));
    expect((await listRewrites())[0].editedSince).toBe(true);
    expect(await restoreRewrite(rewrite.id, ADMIN)).toEqual({ editedSince: true });
    expect((await postRow(en.id)).bodyHtml).toContain(ANSWER);
    expect(await restoreRewrite(rewrite.id, ADMIN, { force: true })).toEqual({ restored: true });
    expect(await postRow(en.id)).toMatchObject({ bodyHtml: OLD_BODY, title: "Edited by hand" });
  });

  it("stops before a post that could go past the cost cap, and skips the rest", async () => {
    const { en, it: italian } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id, italian.id], publishWhenPasses: false, costCapUsd: 0.7, source: "csv", requestedBy: ADMIN });
    modelWrites(planV2(), bodyV2());
    expect(await invoke(batchId, memoisedStep())).toEqual({ rewritten: 1, stopped: "cap" });
    const batch = await batchRow(batchId);
    expect(batch.status).toBe("done");
    expect(batch.error).toMatch(/^Stopped at the cost cap: \$0\.\d\d of \$0\.70 spent$/);
    const items = (batch.detail as { items: { status: string; error?: string }[] }).items;
    expect(items.map((item) => item.status)).toEqual(["done", "skipped"]);
    expect(items[1].error).toBe("Not started: the cost cap was reached");
    expect(ai.stream).toHaveBeenCalledTimes(2);
  });

  it("writes nothing once the administrator stopped it, and refuses a second batch while one runs", async () => {
    const { en } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id], publishWhenPasses: false, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    await expect(startRewriteBatch({ postIds: [en.id], publishWhenPasses: false, costCapUsd: 25, source: "csv", requestedBy: ADMIN })).rejects.toThrow("already running");
    expect(await stopRewriteBatch(batchId, ADMIN)).toBe(true);
    expect(await invoke(batchId, memoisedStep())).toEqual({ rewritten: 0 });
    expect(ai.stream).not.toHaveBeenCalled();
    const batch = await batchRow(batchId);
    expect(batch).toMatchObject({ status: "failed", error: `Stopped by ${ADMIN}` });
    expect((batch.detail as { items: { status: string }[] }).items[0].status).toBe("skipped");
  });

  it("marks a post that still fails on its last try, and goes on with the next", async () => {
    const { en, it: italian } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id, italian.id], publishWhenPasses: false, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    // The first plan cannot be written from (two sections); on the last try the post is given up.
    modelWrites(planV2({ sections: HEADINGS.slice(0, 2).map((heading) => ({ heading, covers: "x", subheadings: [], table: "", links: [] })) }), planV2(), bodyV2("<p>SEO locale per idraulici: farsi trovare da chi cerca un idraulico in zona.</p>"));
    expect(await invoke(batchId, memoisedStep(), 2)).toEqual({ rewritten: 1 });
    const items = (await batchRow(batchId)).detail as { items: { status: string; error?: string }[] };
    expect(items.items.map((item) => item.status)).toEqual(["failed", "done"]);
    expect(items.items[0].error).toContain("The plan has 2 sections");
    // The refused answer was paid for: it is counted.
    expect(Object.keys(((await batchRow(batchId)).detail as { costs: Record<string, number> }).costs)).toContain("1-refused-3");
  });

  it("ends the batch when the job fails for good", async () => {
    const { en } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id], publishWhenPasses: false, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    await job.config.onFailure({ event: { data: { event: { data: { batchId } } } }, error: new Error("boom"), logger });
    const batch = await batchRow(batchId);
    expect(batch).toMatchObject({ status: "failed", error: "boom" });
    expect(await test.db.select().from(blogAutopilotRuns).where(and(eq(blogAutopilotRuns.trigger, "rewrite-batch"), eq(blogAutopilotRuns.status, "running")))).toEqual([]);
  });
});

describe("saving a rewrite", () => {
  const draftOf = (bodyHtml: string): BlogPostInput => ({
    title: "x",
    slug: "x",
    description: "A new description for the post, written by the new writer for search results and cards.",
    seoTitle: "",
    primaryKeyword: "",
    secondaryKeywords: [],
    breadcrumbLabel: "",
    category: "Playbooks",
    author: "Dumitru Culiuc",
    shortAnswer: "New short answer.",
    tldr: [],
    bodyHtml,
    faqs: [],
    sources: [],
    locale: "en",
  });
  const passing = () => checkBlogQuality({ bodyHtml: articleBody(), shortAnswer: "x", faqs: [], primaryKeyword: "", length: { words: 1_300, range: { min: 0, max: 100_000 } } });

  it("is idempotent for a batch and post: a retry after the commit returns the rewrite already kept, applied once", async () => {
    const { en } = await seedPosts();
    const { batchId } = await startRewriteBatch({ postIds: [en.id], publishWhenPasses: true, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    const source = (await rewriteSource(en.id))!;
    const save = () => saveRewrite({ batchId, source, draft: draftOf(articleBody()), quality: passing(), costUsd: 0.3, warnings: [], apply: true, actor: ADMIN });
    const first = await save();
    expect(first).toMatchObject({ applied: true, missingPictures: [] });
    // The retry still carries the post's version from before the first save: it must not apply again, or fail.
    const again = await save();
    expect(again).toEqual({ rewriteId: first.rewriteId, applied: true, missingPictures: [] });
    expect(await test.db.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.trigger, "rewrite"))).toHaveLength(1);
    expect((await postRow(en.id)).version).toBe(4);
    // The batch's line was marked in the same transaction.
    expect(((await batchRow(batchId)).detail as { items: unknown[] }).items[0]).toMatchObject({ status: "done", rewriteId: first.rewriteId, applied: true, passed: true });
  });

  it("never applies by itself a rewrite that would lose a picture, and says which", async () => {
    const { en } = await seedPosts();
    await test.db
      .update(blogPosts)
      .set({ bodyHtml: `${OLD_BODY}<img src="data:image/png;base64,xx" alt="An inline chart">`, version: 3 })
      .where(eq(blogPosts.id, en.id));
    const { batchId } = await startRewriteBatch({ postIds: [en.id], publishWhenPasses: true, costCapUsd: 25, source: "csv", requestedBy: ADMIN });
    const source = (await rewriteSource(en.id))!;
    const saved = await saveRewrite({ batchId, source, draft: draftOf(articleBody()), quality: passing(), costUsd: 0.3, warnings: [], apply: true, actor: ADMIN });
    expect(saved).toMatchObject({ applied: false, missingPictures: ["An inline chart"] });
    expect((await postRow(en.id)).bodyHtml).toContain("Old words here");
    const [row] = await listRewrites();
    expect(row).toMatchObject({ state: "pending", missingPictures: ["An inline chart"] });
    expect(row.warnings.at(-1)).toContain("1 of the post's pictures could not be carried into the rewrite (An inline chart)");
    expect(((await batchRow(batchId)).detail as { items: { error?: string; applied: boolean }[] }).items[0]).toMatchObject({ applied: false, error: "1 picture could not be carried over: waiting for you" });
    // The carried picture is in the rewrite.
    const [stored] = await test.db.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, row.id));
    expect((stored.detail as { rewrite: { bodyHtml: string } }).rewrite.bodyHtml).toContain('src="https://storage.example/blog/diagram.webp"');
  });
});

describe("Search Console's rows for RepGet's own site", () => {
  it("reads one copy of repget.com when it is connected more than once, not the sum", async () => {
    await test.db.delete(gscPageMetrics);
    const older = await seedWebsite(test, { status: null });
    const newer = await seedWebsite(test, { status: null });
    await test.db.update(websites).set({ domain: "repget.com" }).where(eq(websites.id, older.websiteId));
    await test.db.update(websites).set({ domain: "www.repget.com" }).where(eq(websites.id, newer.websiteId));
    const now = new Date("2026-12-12T10:00:00Z");
    const row = (websiteId: string, date: string, impressions: number) => ({ websiteId, date, pageUrl: "https://www.repget.com/blog/local-seo-for-plumbers", clicks: 1, impressions });
    await test.db.insert(gscPageMetrics).values([
      row(older.websiteId, "2026-12-01", 100),
      row(older.websiteId, "2026-12-02", 100),
      row(newer.websiteId, "2026-12-01", 100),
      row(newer.websiteId, "2026-12-02", 100),
      row(newer.websiteId, "2026-12-10", 50),
    ]);
    const found = await searchConsoleRows(now);
    expect(found).toMatchObject({ domain: "www.repget.com", through: "2026-12-10" });
    expect(found?.rows).toEqual([{ url: "https://www.repget.com/blog/local-seo-for-plumbers", clicks: 3, impressions: 250 }]);
  });
});
