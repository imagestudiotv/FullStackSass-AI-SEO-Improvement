import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: mocks.create } },
  isAiConfigured: () => true,
}));

import { checkArticleEvidence } from "./evidence-check";
import { correctResearchDraft, needsEvidenceCorrection } from "./evidence-correction";
import type { ArticleBrief } from "./generate";
import type { ResearchBrief } from "./research-types";

const brief: ArticleBrief = {
  title: "Platouri pentru petreceri", targetKeyword: "platouri petrecere", intent: "commercial", relatedKeywords: [], brandName: "Platouri Demo",
  industry: "Catering", country: "Romania", language: "Romanian", description: "Platouri reci.", targetAudience: null, services: ["Platouri"],
  customInstructions: null, articleInstructions: null, tone: null, avoid: null, vocabulary: null, usps: [], facts: ["Ridicare din magazin"],
  socialLinks: [], backlink: null, articleStyle: null, targetWordCount: null, internalLinkTarget: 3, tableOfContents: false, authorPerspective: false,
  mentionSimilarProducts: false, comparisonTable: false, imageStyle: null, imageBrief: null, imageInstructions: null, guarded: true,
  voice: { person: "we", basis: "setting" },
  offers: [{ id: "O1", name: "Platou pentru 6 persoane", quote: "Platou pentru 6 persoane, de la 180 lei", price: "de la 180 lei", url: "https://shop.example/platou-6", pageTitle: null, origin: "page", observedAt: "2026-12-16" }],
};
const research: ResearchBrief = {
  version: 1, status: "unavailable", mode: "on", question: "q", intent: "commercial", businessAngle: "", subquestions: [], sources: [], claims: [],
  warnings: ["No readable sources."], checkedAt: "2026-12-16",
};
const html = `<h2>Platouri</h2><p>Livrăm gratuit în <strong>toată țara</strong>, mereu. ${"Alegeți platoul după numărul de invitați. ".repeat(30)}</p>`;
const finding = { kind: "delivery", sentence: "This business does not state free delivery.", excerpt: "Livrăm gratuit în toată țara" };
const answer = (text: string, stop = "end_turn") => mocks.create.mockResolvedValue({ model: "m", stop_reason: stop, content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });
afterEach(() => vi.resetAllMocks());

describe("the meaning check of the safer writer", () => {
  it("runs without any research, against the business's own offers, and keeps the exact words", async () => {
    answer(JSON.stringify({ findings: [finding, { kind: "unsupported", sentence: "About another text.", excerpt: "completely different English words here" }] }));
    const measure = vi.fn();
    const result = await checkArticleEvidence(html, brief, research, measure);
    expect(result).toEqual({ checked: true, issues: [finding.sentence], findings: [{ kind: "delivery", text: finding.sentence, excerpt: finding.excerpt }] });
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0].messages[0].content).toContain("de la 180 lei");
    expect(measure).toHaveBeenCalledWith(expect.objectContaining({ task: "evidence_check", promptVersion: expect.stringMatching(/-safe1$/) }));
  });

  it.each([
    ["no JSON", "The article looks fine.", "end_turn"],
    ["another shape", JSON.stringify({ issues: [] }), "end_turn"],
    ["an unknown kind", JSON.stringify({ findings: [{ ...finding, kind: "style" }] }), "end_turn"],
    ["cut off", JSON.stringify({ findings: [] }), "max_tokens"],
    ["only words of another text", JSON.stringify({ findings: [{ ...finding, excerpt: "completely different English words here" }] }), "end_turn"],
  ])("an unusable answer is not a pass: %s", async (_, text, stop) => {
    answer(text, stop);
    const result = await checkArticleEvidence(html, brief, research);
    expect(result).toMatchObject({ checked: false, findings: [] });
    expect(result.issues).toHaveLength(1);
  });

  it("reports a text too long to read instead of reading part of it", async () => {
    expect(await checkArticleEvidence(`<p>${"cuvinte ".repeat(9000)}</p>`, brief, research)).toMatchObject({ checked: false });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("the safer writer's correction", () => {
  it("also corrects without enough research, only when guarded and only after a check that ran", async () => {
    const flagged = { ...research, quality: { checked: true, issues: [finding.sentence] } };
    expect(needsEvidenceCorrection(html, flagged)).toBe(false);
    expect(needsEvidenceCorrection(html, flagged, { guarded: true })).toBe(true);
    expect(needsEvidenceCorrection(html, { ...flagged, quality: { checked: false, issues: ["x"] } }, { guarded: true })).toBe(false);
    answer(JSON.stringify({ bodyHtml: html.replace("Livrăm gratuit în <strong>toată țara</strong>, mereu. ", "") }));
    const corrected = await correctResearchDraft(html, brief, flagged);
    expect(corrected.bodyHtml).not.toContain("gratuit");
    expect(mocks.create.mock.calls[0][0].messages[0].content).toContain("https://shop.example/platou-6");
    await expect(correctResearchDraft(html, { ...brief, guarded: false }, flagged)).rejects.toThrow(/not eligible/);
  });
});
