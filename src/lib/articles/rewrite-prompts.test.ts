import { beforeEach, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: ai.create } },
  isAiConfigured: () => true,
}));

import { correctResearchDraft } from "./evidence-correction";
import { correctArticleFormat } from "./format";
import { briefContext, type ArticleBrief } from "./generate";
import type { ResearchBrief } from "./research-types";
import type { RewriteContext } from "./rewrite-keep";

const MINE = "We collect every tray ourselves the next morning.";
const body = `<p>${"Platters for a family lunch. ".repeat(30)}</p><h2>Trays</h2><p>${MINE}</p>`;
const rewrite: RewriteContext = {
  mode: "refresh", text: body, cut: false, live: { url: null, everLive: false }, performance: null,
  current: { title: "Platters", slug: "platters", metaDescription: null, bodyHtml: body, imageUrl: null, imageAlt: null },
  edits: { known: true, added: [MINE], removed: [], heavy: false, links: [], metaEdited: false, banners: { header: "same", footer: "same" } },
};
const brief: ArticleBrief = {
  guarded: true, rewrite, title: "Platters", targetKeyword: "platters", intent: "informational", relatedKeywords: [],
  brandName: "Platouri Demo", industry: "Catering", country: null, language: "English", description: null, targetAudience: null, services: [],
  customInstructions: null, articleInstructions: null, tone: null, avoid: null, vocabulary: null, usps: [], facts: [], socialLinks: [], backlink: null,
  articleStyle: null, targetWordCount: null, internalLinkTarget: 0, tableOfContents: false, authorPerspective: false, mentionSimilarProducts: false,
  comparisonTable: false, imageStyle: null, imageBrief: null, imageInstructions: null,
};
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", checkedAt: "2026-12-16", question: "q", intent: "informational", businessAngle: "", subquestions: [],
  sources: [], claims: [], warnings: [], quality: { checked: true, issues: ["x"] },
};

beforeEach(() => {
  ai.create.mockReset().mockResolvedValue({
    model: "m", stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "text", text: JSON.stringify({ bodyHtml: body }) }],
  });
});

it("shows the current article to the outline and the body of a guarded article only", () => {
  for (const options of [{}, { sitePages: true }]) expect(briefContext(brief, options)).toContain(MINE);
  expect(briefContext({ ...brief, guarded: false })).toBe(briefContext({ ...brief, guarded: false, rewrite: undefined }));
  expect(briefContext({ ...brief, guarded: false })).not.toContain(MINE);
});

it.each([
  ["evidence", (input: ArticleBrief) => correctResearchDraft(body, input, research)],
  ["format", (input: ArticleBrief) => correctArticleFormat(body, input, { format: "how_to", minItems: null, basis: "serp", results: 5 }, { delivers: false, items: null, problems: ["x"] })],
])("the %s correction is told which passages are a person's, when there are any", async (_name, correct) => {
  await correct(brief);
  await correct({ ...brief, rewrite: null });
  const [told, plain] = ai.create.mock.calls.map(([request]) => JSON.stringify(request));
  expect(told).toContain("passages_a_person_wrote");
  expect(plain).not.toContain("passages_a_person_wrote");
});
