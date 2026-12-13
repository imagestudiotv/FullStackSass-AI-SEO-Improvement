import { eq } from "drizzle-orm";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { blogAutopilot, blogAutopilotRuns, blogAutopilotTopics, blogPosts, jobOutbox, platformControls } from "@/lib/db/schema";
import { message, partReplies, planReply } from "@/test/blog-autopilot";
import { ANSWER, articleBody } from "@/test/blog-writer-v2";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The blog autopilot with the "New blog writer" switch (Daniel, 2026-12-12;
 * lib/blog/writer-v2/switch.ts): ON, a topic is planned to a length that fits
 * it, written in one call, checked, fixed at most once and saved as a draft
 * with the check's verdict; OFF (the default), the run is the house-style
 * writer's, step for step (blog-autopilot.test.ts covers it in full).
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
const images = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/lib/images/generate", () => ({ generateOpenAiImage: images.generate, isOpenAiImageConfigured: () => true }));
vi.mock("@/lib/images/storage", () => ({
  isImageStorageConfigured: () => true,
  storeArticleImage: async (_folder: string, sub: string) => `https://storage.example/article-images/blog/${sub}/1.webp`,
}));
const mail = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/lib/email/send", () => ({ sendEmail: mail.send }));

import { startAutopilotRun } from "@/lib/blog/autopilot/run";
import { bodyParts } from "@/lib/blog/autopilot/write";
import { BLOG_WRITER_V2_CONTROL_KEY } from "@/lib/blog/writer-v2/switch";

import { blogAutopilotRun } from "./blog-autopilot";

type Handler = (input: unknown) => Promise<unknown>;
const job = blogAutopilotRun as unknown as { handler: Handler };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

let test: TestDb;

beforeAll(async () => {
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://www.repget.com");
  vi.stubEnv("ADMIN_EMAILS", "admin@repget.test");
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  await test.db.delete(blogAutopilotRuns);
  await test.db.delete(blogAutopilotTopics);
  await test.db.delete(blogPosts);
  await test.db.delete(jobOutbox);
  await test.db.delete(blogAutopilot);
  await test.db.delete(platformControls);
  // English only.
  await test.db.insert(blogAutopilot).values({ key: "blog", languages: [] });
  inngestMock.send.mockReset();
  inngestMock.send.mockResolvedValue({ ids: ["evt"] });
  ai.stream.mockReset();
  ai.stream.mockImplementation(() => {
    throw new Error("an unexpected model call");
  });
  images.generate.mockReset();
  images.generate.mockImplementation(async () => ({ data: await sharp({ create: { width: 1536, height: 1024, channels: 3, background: "#fff" } }).png().toBuffer(), costUsd: 0.19 }));
  mail.send.mockReset();
  mail.send.mockResolvedValue({ ok: true, id: "email" });
});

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
function modelWrites(...replies: unknown[]) {
  for (const reply of replies) ai.stream.mockImplementationOnce(() => ({ finalMessage: async () => reply }));
}
const invoke = (runId: string, step: unknown) => job.handler({ event: { data: { runId } }, step, logger, attempt: 0, maxAttempts: 3 });

async function switchWriter(on: boolean) {
  await test.db
    .insert(platformControls)
    .values({ key: BLOG_WRITER_V2_CONTROL_KEY, enabled: on })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on } });
}

async function queuedRun() {
  await test.db.insert(blogAutopilotTopics).values({ topic: "Local SEO for plumbers", keyword: "local SEO for plumbers", sortOrder: 1 });
  const outcome = await startAutopilotRun({ trigger: "manual", requestedBy: "admin@repget.test" });
  if (!("claimed" in outcome)) throw new Error("no claim");
  return outcome.claimed;
}

const HEADINGS = Array.from({ length: 7 }, (_, index) => `Section ${index + 1} heading h${index + 1}x`);
const planV2 = () =>
  message(
    planReply({
      searchIntent: "informational",
      format: "how_to",
      scope: "narrow",
      sections: HEADINGS.map((heading) => ({ heading, covers: "What it covers.", subheadings: [], table: "", links: [] })),
      pictures: [{ afterSection: 2, title: "From search to call", idea: "A flow from search to call", labels: ["Search", "Call"], alt: "How a local search becomes a call" }],
      faqQuestions: ["How long does local SEO take for a plumber?"],
    }),
  );
const FAQS = [{ question: "How long does local SEO take for a plumber?", answer: "<p>Most plumbers see more calls within two or three months.</p>" }];

describe("the new blog writer, switched on", () => {
  it("plans the length from the topic, writes the body in one call, checks it and saves a draft with the verdict", async () => {
    await switchWriter(true);
    const claim = await queuedRun();
    expect(claim.writer).toBe("v2");
    modelWrites(planV2(), message({ bodyHtml: articleBody(), faqs: FAQS }));
    const step = memoisedStep();
    const result = (await invoke(claim.runId, step)) as { written: boolean; postId: string };

    expect(result.written).toBe(true);
    expect(step.ran).toEqual([
      "load-run",
      "plan-article-v2",
      "write-body-v2",
      "author",
      "check-article-v2",
      "check-article",
      "can-make-pictures",
      "picture-en-1",
      "save-draft",
      "languages",
      "english-source",
      "finish-run",
      "email-admins",
    ]);
    expect(ai.stream).toHaveBeenCalledTimes(2);
    // Both calls share the new writer's instructions (cached after the first), with its rules in them.
    const systems = ai.stream.mock.calls.map(([params]) => JSON.stringify((params as { system: unknown }).system));
    expect(new Set(systems).size).toBe(1);
    expect(systems[0]).toContain("delve");

    const [post] = await test.db.select().from(blogPosts).where(eq(blogPosts.id, result.postId));
    // Always a draft: nothing the autopilot writes is published by itself.
    expect(post).toMatchObject({ status: "draft", locale: "en", slug: "local-seo-for-plumbers", author: "Dumitru Culiuc" });
    expect(post.bodyHtml).toContain(ANSWER);
    expect((post.bodyHtml.match(/<h2>/g) ?? []).length).toBe(7);
    expect(post.faqs).toHaveLength(1);

    const [run] = await test.db.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, claim.runId));
    const detail = run.detail as { writer: string; quality: { passed: boolean; metrics: { target: number; h2: number } }; length: { words: number; intent: string; format: string }; warnings: string[] };
    expect(detail.writer).toBe("v2");
    expect(detail.quality.passed).toBe(true);
    expect(detail.quality.metrics).toMatchObject({ target: 1_300, h2: 7 });
    expect(detail.length).toMatchObject({ words: 1_300, intent: "informational", format: "how_to" });
    expect(detail.warnings).toEqual([]);
  });

  it("fixes a failing draft once, only where it failed, and saves it as a draft with the reasons if it still fails", async () => {
    await switchWriter(true);
    const claim = await queuedRun();
    const hype = "<p>Good reviews will supercharge your calls this month q9z.</p>";
    modelWrites(
      planV2(),
      message({ bodyHtml: articleBody({ extra: (n) => (n === 3 ? hype : "") }), faqs: FAQS }),
      // The fix rewrites section 3 but keeps the word: the draft is saved anyway, with the reasons.
      message({ bodyHtml: "", blocks: [{ index: 3, html: `<h2>${HEADINGS[2]}</h2><p>Reviews supercharge calls q8z.</p>` }, { index: 5, html: "<p>Not asked for.</p>" }], shortAnswer: "", faqsChanged: false, faqs: [] }),
    );
    const step = memoisedStep();
    const result = (await invoke(claim.runId, step)) as { postId: string };
    expect(step.ran.slice(0, 7)).toEqual(["load-run", "plan-article-v2", "write-body-v2", "author", "check-article-v2", "fix-article-v2", "check-article"]);
    expect(ai.stream).toHaveBeenCalledTimes(3);
    // The fix was sent only the failing block.
    const fixRequest = JSON.stringify(ai.stream.mock.calls[2][0]);
    expect(fixRequest).toContain('<block index=\\"3\\">');
    expect(fixRequest).not.toContain('<block index=\\"4\\">');

    const [post] = await test.db.select().from(blogPosts).where(eq(blogPosts.id, result.postId));
    expect(post.status).toBe("draft");
    expect(post.bodyHtml).toContain("Reviews supercharge calls q8z.");
    // A block that was not asked for is left as it was.
    expect(post.bodyHtml).not.toContain("Not asked for.");
    const [run] = await test.db.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, claim.runId));
    const detail = run.detail as { quality: { passed: boolean; firstPass: { passed: boolean } }; warnings: string[] };
    expect(detail.quality.passed).toBe(false);
    expect(detail.quality.firstPass.passed).toBe(false);
    expect(detail.warnings).toEqual(expect.arrayContaining([expect.stringContaining('Quality check (AI phrases): Uses phrases that read as AI-written: "supercharge".')]));
  });

  it("finishes a run with the writer it started with, whatever the switch says later", async () => {
    await switchWriter(true);
    const claim = await queuedRun();
    await switchWriter(false);
    modelWrites(planV2(), message({ bodyHtml: articleBody(), faqs: FAQS }));
    const step = memoisedStep();
    await invoke(claim.runId, step);
    expect(step.ran).toContain("write-body-v2");
  });
});

describe("the new blog writer, switched off (the default)", () => {
  it("leaves the run to the house-style writer, step for step", async () => {
    const claim = await queuedRun();
    expect(claim.writer).toBeUndefined();
    const [run] = await test.db.select().from(blogAutopilotRuns).where(eq(blogAutopilotRuns.id, claim.runId));
    expect(run.detail).not.toHaveProperty("writer");
    modelWrites(message(planReply({ pictures: [] })), ...partReplies(bodyParts(10)).map((part) => message(part)));
    const step = memoisedStep();
    await invoke(claim.runId, step);
    expect(step.ran.slice(0, 6)).toEqual(["load-run", "plan-article", "write-part-1", "write-part-2", "write-part-3", "check-article"]);
    expect(step.ran).not.toContain("check-article-v2");
  });
});
