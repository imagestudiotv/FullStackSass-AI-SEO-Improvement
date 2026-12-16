import { describe, expect, it } from "vitest";

import { costBreakdown, freeMonthForecast, guardedArticleUsd, optionalWorkFits, SETUP_USD, type ArticleShape, type OptionalWork, type RecordedCost } from "./article-budget";

// Fixed here, so a change of the live price list does not move what the rule is tested on.
const rates = { model: "m", prices: { m: { inputPer1k: 0.004, outputPer1k: 0.02, cacheReadPer1k: 0.0002 } } };

describe("the cost forecast", () => {
  const lean: ArticleShape = { corrections: 0, bodyPictures: 0, banners: false };

  it.each<[string, ArticleShape, number, boolean, number]>([
    ["no extras and nothing to correct", lean, 0.78, true, 3],
    ["no extras, one correction", { ...lean, corrections: 1 }, 1.09, false, 2],
    ["pictures and banners, nothing to correct", { corrections: 0, bodyPictures: 3, banners: true }, 1.32, false, 1],
    ["everything, both corrections", { corrections: 2, bodyPictures: 3, banners: true }, 1.94, false, 1],
  ])("three Free articles and the setup under $3: %s", (_name, shape, articleUsd, fits, articlesThatFit) => {
    const each = guardedArticleUsd(shape, rates);
    expect(each).toBeCloseTo(articleUsd, 2);
    expect(freeMonthForecast({ capUsd: 3, articleUsd: each, articles: 3 })).toEqual({ totalUsd: SETUP_USD + 3 * each, fits, articlesThatFit });
  });

  it("gives no forecast for a model without a price, rather than a free one", () => {
    expect(() => guardedArticleUsd(lean, { ...rates, model: "unpriced" })).toThrow("No price");
  });
});

describe("optionalWorkFits", () => {
  it.each<[OptionalWork, number, boolean]>([
    // The correction and its check would fit; the cover after them would not.
    ["second_correction", 0.4, false],
    ["second_correction", 0.53, true],
    ["body_pictures", 0.2, false],
    ["body_pictures", 0.23, true],
    ["body_picture", 0.19, false],
    ["body_picture", 0.2, true],
    ["article_graphic", 0.06, false],
    ["banner_words", 0.04, false],
    ["banner_words", 0.05, true],
    ["banner_words", 0, false],
  ])("%s with $%s left: %s", (work, left, fits) => {
    expect(optionalWorkFits(work, left, rates)).toBe(fits);
  });
});

describe("costBreakdown", () => {
  const row = (minute: number, purpose: string, costUsd: number | null, more: Partial<RecordedCost> = {}): RecordedCost => ({ at: new Date(Date.UTC(2026, 11, 1, 0, minute)), purpose, costUsd, ...more });

  it("keeps measured, estimated and unknown apart, by stage", () => {
    const { stages, wasted } = costBreakdown([
      row(1, "keyword_clustering", 0.03),
      row(2, "keyword_intent", 0.02),
      row(3, "article_body", 0.2, { articleId: "a", runId: "r", costBasis: "usage_estimate" }),
      row(4, "article_evidence_check", null, { articleId: "a", runId: "r", costBasis: "unknown" }),
      row(5, "article_header", 0.165, { articleId: "a" }),
      row(6, "article_body_image", 0.0412, { articleId: "a" }),
    ], new Set(["a"]));
    expect(stages.setup).toEqual({ measuredUsd: 0.02, estimatedUsd: 0.03, unknownCalls: 0 });
    expect(stages.writing).toEqual({ measuredUsd: 0.2, estimatedUsd: 0, unknownCalls: 0 });
    expect(stages.checks).toEqual({ measuredUsd: 0, estimatedUsd: 0, unknownCalls: 1 });
    expect(stages.pictures).toEqual({ measuredUsd: 0.0412, estimatedUsd: 0.165, unknownCalls: 0 });
    expect(wasted).toEqual({ measuredUsd: 0, estimatedUsd: 0, unknownCalls: 0 });
  });

  it("counts as wasted an undelivered article, an earlier run and a cut-off answer", () => {
    const run = (runId: string, articleId = "a") => ({ articleId, runId, costBasis: "usage_estimate" });
    const { wasted } = costBreakdown([
      row(1, "article_body", 1, run("first")),
      row(2, "article_header", 0.165, { articleId: "a" }),
      row(3, "article_outline", 10, { ...run("second"), outcome: "max_tokens" }),
      row(4, "article_outline", 100, run("second")),
      row(5, "article_body", 1000, run("other", "never-delivered")),
    ], new Set(["a"]));
    expect(wasted).toEqual({ measuredUsd: 1011, estimatedUsd: 0.165, unknownCalls: 0 });
  });
});
