import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
  The article writer's requests, exactly, for a website the quality switch
  (lib/quality/switch.ts) leaves off. Recorded BEFORE the quality work
  changed the writer, so the snapshot file is the proof that switch-off is
  today's writer: same models, same prompts, same request shape. A diff in
  __snapshots__/switch-off-baseline.json is a change for every customer.
*/
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { articleTask, type ArticleTask } from "@/lib/ai/article-tasks";
import { correctResearchDraft } from "./evidence-correction";
import { generateBody, generateOutline, type ArticleBrief } from "./generate";
import { checkResearchEvidence } from "./research";
import type { ResearchBrief } from "./research-types";

const TASKS: ArticleTask[] = ["research_plan", "source_selection", "research", "outline", "body", "evidence_check", "evidence_correction",
  "image_scene", "body_scenes", "format_classify", "format_check", "format_correction"];

const quote = "Official documentation explains how to verify ownership of a website in a few steps.";
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", checkedAt: "2026-10-20", question: "How to verify a website?", intent: "informational",
  businessAngle: "Website setup", subquestions: ["What is verification?"],
  sources: [{ id: "S1", url: "https://example.org/guide", title: "Guide", excerpt: quote, retrievedAt: "2026-10-20T00:00:00Z" }],
  claims: [{ sourceId: "S1", text: quote, quote }], warnings: [], quality: { checked: true, issues: ["Unsupported claim"] },
};

const brief: ArticleBrief = {
  title: "Verify a website", targetKeyword: "website verification", intent: "informational", relatedKeywords: ["site ownership"],
  brandName: "Example Studio", industry: "Web design", country: "Italy", language: "English", description: "A small web studio.",
  targetAudience: "Small businesses", services: ["Web design", "SEO"], customInstructions: "Mention local businesses.",
  articleInstructions: "Keep it practical.", tone: "Warm", avoid: "Jargon", vocabulary: "say site, not webpage",
  usps: ["Fixed prices"], facts: ["Founded in 2015"], socialLinks: [{ platform: "Instagram", url: "https://instagram.com/example" }],
  backlink: null, articleStyle: "expert", targetWordCount: null, internalLinkTarget: 3, tableOfContents: true,
  authorPerspective: false, mentionSimilarProducts: false, comparisonTable: true, tableCount: 2, faqSection: true,
  imageStyle: null, imageBrief: null, imageInstructions: null,
  format: { format: "how_to", minItems: null, basis: "serp", results: 10 },
};
const outline = { sections: [{ heading: "Steps", subheadings: ["First"], points: ["Do it"] }], metaDescription: "Meta", faq: ["Why?"] };
const html = `<h2>Steps</h2><p>${"Verify your website by following the official steps carefully. ".repeat(12)}</p>`;

const reply = (text: string) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });

beforeEach(() => {
  for (const task of TASKS) vi.stubEnv(`ARTICLE_MODEL_${task.toUpperCase()}`, "");
});
afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

describe("the writer with the quality switch off", () => {
  it("routes every task to today's models", async () => {
    const routes = Object.fromEntries(TASKS.flatMap((task) => [[task, articleTask(task)], [`${task}:researched`, articleTask(task, true)]]));
    await expect(JSON.stringify(routes, null, 2)).toMatchFileSnapshot("./__snapshots__/switch-off-baseline.routes.json");
  });

  it("sends today's outline, body, evidence check and correction requests", async () => {
    mocks.create
      .mockResolvedValueOnce(reply(JSON.stringify(outline)))
      .mockResolvedValueOnce(reply(JSON.stringify(outline)))
      .mockResolvedValueOnce(reply(html))
      .mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: html })))
      .mockResolvedValueOnce(reply(JSON.stringify({ issues: [] })))
      .mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: html })));
    await generateOutline(brief);
    await generateOutline({ ...brief, research });
    await generateBody(brief, outline);
    await generateBody({ ...brief, research }, outline);
    await checkResearchEvidence(html, { ...brief, research }, research);
    await correctResearchDraft(html, { ...brief, research }, research);
    const requests = mocks.create.mock.calls.map(([request]) => request);
    expect(requests).toHaveLength(6);
    await expect(JSON.stringify(requests, null, 2)).toMatchFileSnapshot("./__snapshots__/switch-off-baseline.requests.json");
  });
});
