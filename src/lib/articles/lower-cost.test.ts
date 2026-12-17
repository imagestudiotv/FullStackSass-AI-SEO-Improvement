import { afterEach, describe, expect, it, vi } from "vitest";

import { articleTask, LOWER_COST_MODEL, LOWER_COST_TASKS, QUALITY_WRITER_MODEL, type ArticleTask } from "@/lib/ai/article-tasks";
import { PRICING } from "@/lib/usage";

import { lowerCostEstimate } from "./article-budget";
import { lowerCostBodyPictures, LOWER_COST_IMAGE_QUALITY } from "./lower-cost-rules";

/** "Lower-cost articles" (client, 2026-12-18): what changes with the setting on, and that nothing does with it off. */

const CHEAPER: ArticleTask[] = ["research_plan", "source_selection", "research", "evidence_check", "format_classify", "format_check"];
const WRITER: ArticleTask[] = ["outline", "body", "evidence_correction", "format_correction", "length_correction", "image_scene", "banner_text"];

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
});
