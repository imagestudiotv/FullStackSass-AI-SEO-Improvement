import { afterEach, describe, expect, it, vi } from "vitest";

import { articleTask, estimatedAiCost, LOWER_COST_MODEL, LOWER_COST_TASKS, QUALITY_WRITER_MODEL, type ArticleTask } from "@/lib/ai/article-tasks";
import { QUICK_EFFORT } from "@/lib/ai/thinking";
import { llmCostUsd, PRICING } from "@/lib/usage";

import { lowerCostEstimate, stepCostUsd } from "./article-budget";
import { lowerCostBodyPictures, LOWER_COST_IMAGE_QUALITY } from "./lower-cost-rules";

/** "Lower-cost articles" (client, 2026-12-18): what changes with the setting on, and that nothing does with it off. */

const CHEAPER: ArticleTask[] = ["research_plan", "source_selection", "research", "evidence_check", "format_classify", "format_check",
  // Step 2 (owner, 2026-12-18): the plan and the short texts.
  "outline", "image_scene", "body_scenes", "banner_text", "visual_blocks"];
// The article text and every full correction (the evidence correction asks the cheaper model for edits first: lower-cost-step2.test.ts).
const WRITER: ArticleTask[] = ["body", "evidence_correction", "format_correction", "length_correction"];
const QUICK: ArticleTask[] = ["research_plan", "image_scene", "body_scenes", "format_classify", "format_check", "visual_blocks", "banner_text"];

afterEach(() => vi.unstubAllEnvs());

describe("the model of each step", () => {
  it("on: research, source selection and checks on the cheaper model, with the effort named; the writing stays", () => {
    expect([...LOWER_COST_TASKS].sort()).toEqual([...CHEAPER].sort());
    for (const guarded of [true, false]) {
      for (const task of CHEAPER) {
        const route = articleTask(task, false, { guarded, lowerCost: true });
        expect(route.model).toBe(LOWER_COST_MODEL);
        expect(route.effort).toBeDefined();
      }
      for (const task of WRITER) expect(articleTask(task, false, { guarded, lowerCost: true })).toEqual(articleTask(task, false, { guarded }));
    }
  });
  it("on: the short steps keep their quick effort and their room", () => {
    for (const task of QUICK) {
      const route = articleTask(task, false, { lowerCost: true });
      expect(route.effort).toBe(QUICK_EFFORT);
      expect(route.maxTokens).toBe(articleTask(task).maxTokens);
      expect(route.promptVersion).toBe(articleTask(task).promptVersion);
    }
    expect(articleTask("outline", true, { lowerCost: true })).toMatchObject({ model: LOWER_COST_MODEL, effort: "medium", maxTokens: articleTask("outline", true).maxTokens });
  });
  it("off: exactly as before", () => {
    for (const task of [...CHEAPER, ...WRITER]) {
      expect(articleTask(task, false, { lowerCost: false })).toEqual(articleTask(task));
      expect(articleTask(task).model).toBe(QUALITY_WRITER_MODEL);
    }
  });
  it("a model named for one step in the environment still wins", () => {
    vi.stubEnv("ARTICLE_MODEL_RESEARCH", "claude-opus-5-5");
    expect(articleTask("research", false, { lowerCost: true }).model).toBe("claude-opus-5-5");
  });
});

describe("pictures", () => {
  it.each([
    [3, true, 1], [3, false, 3], [5, false, 3], [0, true, 0], [1, false, 1],
  ])("a website that asks for %i inside the article (free: %s) gets %i, beside the cover", (setting, free, body) => {
    expect(lowerCostBodyPictures(setting, free)).toBe(body);
  });
  it("are medium quality", () => expect(LOWER_COST_IMAGE_QUALITY).toBe("medium"));
});

describe("the estimate beside the setting", () => {
  it("is lower with the setting on, for both plans", () => {
    const estimate = lowerCostEstimate({ prices: PRICING.llm, model: QUALITY_WRITER_MODEL });
    for (const plan of [estimate.paid, estimate.free]) {
      expect(plan.lowerUsd).toBeGreaterThan(0);
      expect(plan.lowerUsd).toBeLessThan(plan.usualUsd);
    }
    expect(estimate.paid.pictures).toEqual({ usual: 4, lower: 4 });
    expect(estimate.free.pictures).toEqual({ usual: 4, lower: 2 });
  });
  it("as now: unchanged by step 2. On lower cost: about $0.68 Free and $0.76 paid (were $0.95 and $0.92)", () => {
    const estimate = lowerCostEstimate({ prices: PRICING.llm, model: QUALITY_WRITER_MODEL });
    expect(estimate.paid.usualUsd).toBeCloseTo(1.6295, 4);
    expect(estimate.free.usualUsd).toBeCloseTo(1.7415, 4);
    expect(estimate.paid.lowerUsd).toBeCloseTo(0.76215, 4);
    expect(estimate.free.lowerUsd).toBeCloseTo(0.68015, 4);
  });
  it("reckons the evidence correction on lower cost as edits on the cheaper model, a share of them made again in full", () => {
    const rates = { prices: PRICING.llm, model: QUALITY_WRITER_MODEL };
    expect(stepCostUsd("evidence_correction", rates)).toBeCloseTo(0.202, 4);
    // 13,000 in and 2,000 out on Sonnet 5.5, and 1 in 5 of the full correction.
    expect(stepCostUsd("evidence_correction", { ...rates, lowerCost: true })).toBeCloseTo(0.046 + 0.2 * 0.202, 4);
  });
});

describe("the price of Claude Haiku 5.5, for a later test", () => {
  const call = (inputTokens: number, outputTokens: number) => ({ task: "body" as const, model: "claude-haiku-5-5", promptVersion: "", durationMs: 0, inputTokens, outputTokens,
    cacheReadTokens: 0, cacheWriteTokens: 0, cacheWrite1hTokens: 0, outcome: "end_turn" });
  it("is $0.10 in and $0.50 out per million tokens up to a 100K-token prompt, $0.50 and $2.50 above", () => {
    expect(estimatedAiCost(call(100_000, 1_000_000), PRICING.llm)).toBeCloseTo(0.01 + 0.5, 6);
    expect(estimatedAiCost(call(200_000, 1_000_000), PRICING.llm)).toBeCloseTo(0.1 + 2.5, 6);
    expect(llmCostUsd("claude-haiku-5-5", 1_000_000, 0)).toBeCloseTo(0.5, 6);
    expect(llmCostUsd("claude-haiku-5-5", 50_000, 1_000_000)).toBeCloseTo(0.005 + 0.5, 6);
  });
  it("is used by no step", () => {
    for (const task of [...CHEAPER, ...WRITER]) {
      for (const lowerCost of [true, false]) expect(articleTask(task, false, { lowerCost }).model).not.toContain("haiku");
    }
  });
});
