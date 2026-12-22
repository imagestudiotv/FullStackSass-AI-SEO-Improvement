import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { blogAutopilotRuns, blogPosts, jobOutbox } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * "Draft selected with AI" (client, 22 Dec 2026): one background AI draft per
 * language, never two drafts of one language however often it is clicked,
 * and each language's state for the panel. The AI and the queue's delivery
 * are replaced at their boundaries.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/indexnow", () => ({ notifyIndexNow: vi.fn() }));
const ai = vi.hoisted(() => ({ translate: vi.fn(), configured: true }));
vi.mock("@/lib/blog/translate", () => ({ translateBlogPost: ai.translate }));
vi.mock("@/lib/ai/client", () => ({ isAiConfigured: () => ai.configured }));
const outbox = vi.hoisted(() => ({ deliverNow: vi.fn(async () => true) }));
vi.mock("@/lib/jobs/outbox", async (original) => ({ ...(await original<object>()), deliverNow: outbox.deliverNow }));

import { blogTranslationStatus, queueBlogTranslations, saveBlogPost } from "@/lib/admin/blog";
import { jobState, runTranslationJob, TRANSLATION_STALE_MINUTES } from "@/lib/blog/translation-jobs";

let test: TestDb;
const ADMIN = "admin@repget.test";

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://repget.test");
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(() => {
  state.session = { user: { id: "admin_user", email: ADMIN, emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
  ai.configured = true;
  ai.translate.mockReset();
  outbox.deliverNow.mockClear();
});

let n = 0;
async function englishPost() {
  n += 1;
  const result = await saveBlogPost({
    id: null,
    expectedVersion: 0,
    status: "draft",
    post: {
      title: `Local SEO checklist ${n}`,
      slug: "",
      description: "A practical guide.",
      seoTitle: "",
      primaryKeyword: "local seo checklist",
      secondaryKeywords: [],
      breadcrumbLabel: "",
      category: "Guides",
      author: "",
      shortAnswer: "",
      bodyHtml: "<h2>Start</h2><p>Check your listing.</p>",
      faqs: [],
      sources: [],
    },
  });
  if (!result.ok) throw new Error(result.error);
  return result.data.id as string;
}

const translated = (title: string) => ({
  title,
  slug: title.toLowerCase().replace(/[^a-z]+/g, "-"),
  seoTitle: "",
  description: "Una guida.",
  shortAnswer: "",
  tldr: [],
  breadcrumbLabel: "",
  primaryKeyword: "",
  secondaryKeywords: [],
  bodyHtml: "<h2>Inizio</h2><p>Controlla la scheda.</p>",
  faqs: [],
});

const jobsOf = (sourceId: string) => test.db.select().from(blogAutopilotRuns).where(and(eq(blogAutopilotRuns.postId, sourceId), eq(blogAutopilotRuns.trigger, "translation")));

describe("queueing AI drafts for several languages", () => {
  it("starts one background job per language, recorded with the job in the outbox", async () => {
    const id = await englishPost();
    const result = await queueBlogTranslations({ sourceId: id, locales: ["it", "de", "fr"] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.queued).toEqual(["it", "de", "fr"]);
    expect(result.data.jobs.map((job) => [job.locale, job.status]).sort()).toEqual([
      ["de", "queued"],
      ["fr", "queued"],
      ["it", "queued"],
    ]);
    const jobs = await jobsOf(id);
    expect(jobs).toHaveLength(3);
    const events = await test.db.select().from(jobOutbox).where(eq(jobOutbox.name, "blog/translation.draft"));
    for (const job of jobs) expect(events.some((event) => (event.data as { jobId?: string }).jobId === job.id)).toBe(true);
    expect(outbox.deliverNow).toHaveBeenCalledTimes(3);
    // Nothing is written by the click itself.
    expect(ai.translate).not.toHaveBeenCalled();
  });

  it("never queues a language twice: clicked again, or at once, the running job and the existing draft are skipped", async () => {
    const id = await englishPost();
    const [first, second] = await Promise.all([
      queueBlogTranslations({ sourceId: id, locales: ["it", "es"] }),
      queueBlogTranslations({ sourceId: id, locales: ["it", "es"] }),
    ]);
    const queued = [first, second].flatMap((result) => (result.ok ? result.data.queued : []));
    expect(queued.sort()).toEqual(["es", "it"]);
    expect(await jobsOf(id)).toHaveLength(2);

    // The Italian one is written; asked again, it is "exists", the Spanish one still "running".
    ai.translate.mockResolvedValue(translated("Lista SEO locale"));
    const italian = (await jobsOf(id)).find((job) => job.detail.locale === "it")!;
    expect(await runTranslationJob(italian.id)).toBe("done");
    const again = await queueBlogTranslations({ sourceId: id, locales: ["it", "es"] });
    expect(again.ok && again.data).toMatchObject({ queued: [], skipped: [{ locale: "it", reason: "exists" }, { locale: "es", reason: "running" }] });
    expect(await jobsOf(id)).toHaveLength(2);
  });

  it("refuses what cannot be translated, and is for administrators only", async () => {
    const id = await englishPost();
    expect(await queueBlogTranslations({ sourceId: id, locales: [] })).toEqual({ ok: false, error: "Choose at least one language" });
    expect(await queueBlogTranslations({ sourceId: id, locales: ["en"] })).toMatchObject({ ok: false });
    expect(await queueBlogTranslations({ sourceId: id, locales: ["xx"] })).toMatchObject({ ok: false });
    ai.configured = false;
    expect(await queueBlogTranslations({ sourceId: id, locales: ["it"] })).toMatchObject({ ok: false, error: expect.stringMatching(/AI is not set up/) });
    ai.configured = true;
    state.session = { user: { id: "u1", email: "customer@example.test", emailVerified: true }, session: { id: "s1", activeOrganizationId: "o1" } };
    await expect(queueBlogTranslations({ sourceId: id, locales: ["it"] })).rejects.toThrow();
    await expect(blogTranslationStatus(id)).rejects.toThrow();
  });
});

describe("the background job", () => {
  it("writes the draft once: queued -> writing -> ready, linked to the draft; a second delivery does nothing", async () => {
    const id = await englishPost();
    await queueBlogTranslations({ sourceId: id, locales: ["it"] });
    const [job] = await jobsOf(id);
    ai.translate.mockResolvedValue(translated("Lista SEO locale"));
    expect(await runTranslationJob(job.id)).toBe("done");
    expect(await runTranslationJob(job.id)).toBe("skipped");
    expect(ai.translate).toHaveBeenCalledTimes(1);

    const drafts = await test.db.select().from(blogPosts).where(eq(blogPosts.translationOf, id));
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ locale: "it", needsReview: true, status: "draft", createdBy: ADMIN });
    const status = await blogTranslationStatus(id);
    expect(status.ok && status.data.jobs).toEqual([expect.objectContaining({ locale: "it", status: "ready", translationId: drafts[0].id })]);
    expect(status.ok && status.data.translations.map((t) => t.locale)).toEqual(["it"]);
  });

  it("marks a failed draft failed with the reason, saves nothing, and lets the language be started again", async () => {
    const id = await englishPost();
    await queueBlogTranslations({ sourceId: id, locales: ["de"] });
    const [job] = await jobsOf(id);
    ai.translate.mockRejectedValue(new Error("The post is too long to translate in one go"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await runTranslationJob(job.id)).toBe("failed");
    log.mockRestore();
    const status = await blogTranslationStatus(id);
    expect(status.ok && status.data.jobs[0]).toMatchObject({ locale: "de", status: "failed", error: expect.stringMatching(/German draft could not be written: The post is too long/) });
    expect(await test.db.select().from(blogPosts).where(eq(blogPosts.translationOf, id))).toHaveLength(0);
    const again = await queueBlogTranslations({ sourceId: id, locales: ["de"] });
    expect(again.ok && again.data.queued).toEqual(["de"]);
  });
});

describe("a job's state", () => {
  const at = new Date("2026-12-22T10:00:00Z");
  const row = (status: string, detail: Record<string, unknown>, minutesAgo = 1, error: string | null = null) => ({
    id: "j",
    status,
    error,
    detail: { locale: "it", ...detail },
    startedAt: new Date(at.getTime() - minutesAgo * 60_000),
  });

  it("follows the job: queued, writing, ready, failed", () => {
    expect(jobState(row("running", { phase: "queued" }), at).status).toBe("queued");
    expect(jobState(row("running", { phase: "writing" }), at).status).toBe("writing");
    expect(jobState(row("done", { phase: "done", translationId: "t1" }), at)).toMatchObject({ status: "ready", translationId: "t1" });
    expect(jobState(row("failed", { phase: "failed" }, 1, "No answer"), at)).toMatchObject({ status: "failed", error: "No answer" });
  });

  it(`counts a job still running after ${TRANSLATION_STALE_MINUTES} minutes as failed, so it can be started again`, () => {
    expect(jobState(row("running", { phase: "writing" }, TRANSLATION_STALE_MINUTES - 1), at).status).toBe("writing");
    expect(jobState(row("running", { phase: "writing" }, TRANSLATION_STALE_MINUTES + 1), at)).toMatchObject({ status: "failed", error: expect.stringMatching(/stopped without finishing/) });
  });
});
