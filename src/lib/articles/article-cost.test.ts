import { describe, expect, it } from "vitest";

import type { RecordedCost } from "./article-budget";
import { articleCost, articlePart, costText, knownUsd } from "./article-cost";

const row = (purpose: string, costUsd: number | null, more: Partial<RecordedCost> = {}): RecordedCost => ({
  at: new Date("2026-12-18T10:00:00Z"), purpose, costUsd, articleId: "a1", runId: "run-2", outcome: "completed", ...more,
});

describe("what one article cost", () => {
  it("splits words into research, writing, checks and corrections, and images, banners and the rest", () => {
    const cost = articleCost([
      row("article_research_plan", 0.01), row("article_research", 0.1), row("article_outline", 0.05), row("article_body", 0.3),
      row("article_evidence_check", 0.08), row("article_evidence_correction", 0.12), row("article_length_correction", 0.04),
      row("article_image_scene", 0.02), row("article_header", 0.2), row("article_body_image", 0.2),
      row("article_banner_text", 0.03), row("article_translation", 0.09),
      row("article_body", 9, { articleId: "another" }),
    ], { id: "a1", current: true })!;
    expect(knownUsd(cost.wordStages.research)).toBeCloseTo(0.11);
    expect(knownUsd(cost.wordStages.writing)).toBeCloseTo(0.35);
    expect(knownUsd(cost.wordStages.checks)).toBeCloseTo(0.08);
    expect(knownUsd(cost.wordStages.corrections)).toBeCloseTo(0.16);
    expect(knownUsd(cost.words)).toBeCloseTo(0.7);
    expect(knownUsd(cost.images)).toBeCloseTo(0.42);
    expect(cost.pictures).toBe(2);
    expect(knownUsd(cost.banners)).toBeCloseTo(0.03);
    expect(knownUsd(cost.other)).toBeCloseTo(0.09);
    expect(knownUsd(cost.total)).toBeCloseTo(1.24);
    expect(knownUsd(cost.wasted)).toBe(0);
    expect(cost.complete).toBe(true);
  });

  it("counts an earlier try as wasted, inside the total", () => {
    const early = { at: new Date("2026-12-18T08:00:00Z"), runId: "run-1" };
    const cost = articleCost([row("article_outline", 0.05, early), row("article_body", 0.3, early), row("article_outline", 0.05), row("article_body", 0.3)], { id: "a1", current: true })!;
    expect(knownUsd(cost.wasted)).toBeCloseTo(0.35);
    expect(knownUsd(cost.total)).toBeCloseTo(0.7);
  });

  it("never turns a missing cost into $0", () => {
    expect(articleCost([], { id: "a1", current: true })).toBeNull();
    const unknown = articleCost([row("article_body", null, { costBasis: "unknown" })], { id: "a1", current: true })!;
    expect(unknown.total.unknownCalls).toBe(1);
    expect(costText(unknown.total)).toBeNull();
    // A call without a cost beside one with: the sum, and the count of what is missing.
    const mixed = articleCost([row("article_body", 0.3), row("article_evidence_check", null, { costBasis: "unknown" })], { id: "a1", current: true })!;
    expect(costText(mixed.total)).toBe("$0.30");
    expect(mixed.total.unknownCalls).toBe(1);
  });

  it("says when the writing itself was not recorded", () => {
    expect(articleCost([row("article_header", 0.2)], { id: "a1", current: true })!.complete).toBe(false);
  });

  it.each([
    ["article_body", "words"], ["article_length_correction", "words"], ["article_header", "images"], ["article_image_scene", "images"],
    ["article_visual_blocks", "banners"], ["article_banner_text", "banners"], ["article_translation", "other"], ["article_indexing", "other"],
  ])("%s is part of %s", (purpose, part) => expect(articlePart(purpose)).toBe(part));
});
