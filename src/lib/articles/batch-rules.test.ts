import { describe, expect, it } from "vitest";

import { BATCH_TASKS, QUALITY_WRITER_MODEL, type ArticleTask } from "@/lib/ai/article-tasks";
import { BATCH_EXPECTED_FACTOR, BATCH_FALLBACK_SHARE, BATCH_PRICE_FACTOR } from "@/lib/ai/batch-rules";
import { PRICING } from "@/lib/usage";

import { lowerCostEstimate, stepCostUsd } from "./article-budget";
import { batchedRun, startedBy, type BatchQuestion } from "./batch-rules";

/** "Half-price daily articles" (client, 18 Dec 2026): which runs are batched, and what an article is reckoned to cost. */

describe("which runs are batched", () => {
  const batched: BatchQuestion = { startedBy: "scheduler", switchCovers: true, firstArticle: false };

  it("the scheduler's article, on a website the switch covers, after its first", () => {
    expect(batchedRun(batched)).toBe(true);
  });
  it.each<[string, Partial<BatchQuestion>]>([
    ["started by a person", { startedBy: "person" }],
    ["the website's first article", { firstArticle: true }],
    ["the switch does not cover the website", { switchCovers: false }],
  ])("never when %s", (_name, change) => {
    expect(batchedRun({ ...batched, ...change })).toBe(false);
  });
  it("only an event that says automatic is the scheduler's: an older event, or a person's, is not", () => {
    expect(startedBy({ automatic: true })).toBe("scheduler");
    for (const data of [{}, { automatic: false }, { automatic: "true" }, { automatic: 1 }]) expect(startedBy(data)).toBe("person");
  });
});

describe("the calls sent as batches", () => {
  it("are the expensive ones; the short steps and the format are sent as before", () => {
    expect([...BATCH_TASKS].sort()).toEqual(["body", "evidence_check", "evidence_correction", "length_correction", "outline", "research", "research_plan", "source_selection"]);
    for (const task of ["image_scene", "body_scenes", "format_classify", "format_check", "format_correction", "visual_blocks", "banner_text"] as ArticleTask[]) {
      expect(BATCH_TASKS.has(task)).toBe(false);
    }
  });
});

describe("the estimate", () => {
  const rates = { prices: PRICING.llm, model: QUALITY_WRITER_MODEL };

  it("a batched step at half price, a share of them at the full price again", () => {
    expect(BATCH_EXPECTED_FACTOR).toBeCloseTo(BATCH_PRICE_FACTOR * (1 - BATCH_FALLBACK_SHARE) + BATCH_FALLBACK_SHARE, 10);
    for (const lowerCost of [false, true]) {
      for (const task of BATCH_TASKS) expect(stepCostUsd(task, { ...rates, lowerCost, batched: true })).toBeCloseTo(BATCH_EXPECTED_FACTOR * stepCostUsd(task, { ...rates, lowerCost }), 10);
      for (const task of ["image_scene", "format_check", "banner_text"] as ArticleTask[]) {
        expect(stepCostUsd(task, { ...rates, lowerCost, batched: true })).toBe(stepCostUsd(task, { ...rates, lowerCost }));
      }
    }
  });

  it("one article as now, on lower cost, and on lower cost + half price", () => {
    const estimate = lowerCostEstimate(rates);
    // As before this change (lower-cost.test.ts).
    expect(estimate.paid.lowerUsd).toBeCloseTo(0.76215, 4);
    expect(estimate.free.lowerUsd).toBeCloseTo(0.68015, 4);
    expect(estimate.paid.batchedUsd).toBeCloseTo(0.52554, 4);
    expect(estimate.free.batchedUsd).toBeCloseTo(0.44354, 4);
    for (const plan of [estimate.paid, estimate.free]) expect(plan.batchedUsd).toBeLessThan(plan.lowerUsd);
  });
});
