import type Anthropic from "@anthropic-ai/sdk";
import { MODELS } from "./client";

export type ArticleTask = "research_plan" | "source_selection" | "research" | "outline" | "body" | "evidence_check" | "evidence_correction" | "image_scene" | "body_scenes"
  | "format_classify" | "format_check" | "format_correction" | "visual_blocks";
export type AiMeasurement = {
  task: ArticleTask;
  model: string;
  promptVersion: string;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cacheWrite1hTokens: number;
  outcome: string;
  usageKnown?: boolean;
};
export type MeasureAi = (measurement: AiMeasurement) => Promise<void>;

/**
 * The model for every reasoning and writing step of a website on the quality
 * switch (lib/quality/switch.ts): the outline and body, choosing and reading
 * the sources, the evidence and format corrections, and the topic plan
 * (lib/keywords/cluster.ts, calendar.ts). Owner decision 2026-11-30: Opus 5.5
 * wherever Sonnet was used. Short sorting and labelling jobs stay on Haiku.
 */
export const QUALITY_WRITER_MODEL = "claude-opus-5-5";

/**
 * Article experiments never change keyword research, GEO, or the marketing blog.
 *
 * `options.qualityV2`: the website is on the quality switch, so every task
 * that otherwise runs on Sonnet (outline, body, source selection, research,
 * evidence and format corrections) defaults to QUALITY_WRITER_MODEL. An
 * ARTICLE_MODEL_* value still wins; the Haiku tasks are unchanged.
 */
export function articleTask(task: ArticleTask, researched = false, options: { qualityV2?: boolean } = {}) {
  const quality = options.qualityV2 === true;
  const writer = quality ? QUALITY_WRITER_MODEL : researched ? "claude-sonnet-5-5" : MODELS.GENERATION;
  const reasoning = quality ? QUALITY_WRITER_MODEL : "claude-sonnet-5-5";
  const defaults = {
    research_plan: MODELS.EXTRACTION,
    // Matching a medium/method across ambiguous search results needs reasoning.
    source_selection: reasoning,
    // Relevance and factual scope require reasoning, not just extraction.
    research: reasoning,
    outline: writer,
    body: writer,
    // Evidence reasoning is not simple extraction: preserve platform/date scope.
    evidence_check: "claude-opus-5-5",
    evidence_correction: reasoning,
    image_scene: MODELS.EXTRACTION,
    body_scenes: MODELS.EXTRACTION,
    // The article's format from the search results, and whether it was delivered (lib/articles/format.ts): short, structured.
    format_classify: MODELS.EXTRACTION,
    format_check: MODELS.EXTRACTION,
    // A rewrite of the article itself: the writer's own model.
    format_correction: writer,
    // The graphic, map card and contact card (lib/articles/blocks/plan.ts): choosing among given facts, short.
    visual_blocks: MODELS.EXTRACTION,
  };
  return {
    model: process.env[`ARTICLE_MODEL_${task.toUpperCase()}`]?.trim() || defaults[task],
    maxTokens: task === "research_plan" || task === "format_classify" ? 1000 : task === "outline" || task === "body" || task === "evidence_correction" || task === "evidence_check" || task === "format_correction" ? 16000 : 4000,
    promptVersion: `article-${task}-${task === "body" ? "v10" : task === "evidence_check" || task === "outline" ? "v9" : task === "evidence_correction" ? "v7" : task === "research" || task === "research_plan" ? "v4" : task === "source_selection" ? "v2" : "v1"}`,
  };
}

export function articleModelExperiment(): boolean {
  return (["research_plan", "source_selection", "research", "outline", "body", "evidence_check", "evidence_correction", "image_scene", "body_scenes",
    "format_classify", "format_check", "format_correction", "visual_blocks"] as const)
    .some(task => Boolean(process.env[`ARTICLE_MODEL_${task.toUpperCase()}`]?.trim()));
}

/** Called before parsing, so refusals, truncated JSON and invalid outputs still count. */
export async function measureResponse(
  task: ArticleTask,
  response: Anthropic.Message,
  startedAt: number,
  measure?: MeasureAi,
) {
  const usage = response.usage;
  await measure?.({
    task, model: response.model, promptVersion: articleTask(task).promptVersion,
    durationMs: Date.now() - startedAt,
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
    cacheWrite1hTokens: usage.cache_creation?.ephemeral_1h_input_tokens ?? 0,
    outcome: response.stop_reason ?? "unknown",
    usageKnown: true,
  });
}

/** Unknown models remain unpriced; never report an unmeasured request as free. */
export function estimatedAiCost(
  usage: AiMeasurement,
  prices: Record<string, { inputPer1k: number; outputPer1k: number; cacheReadPer1k?: number }>,
): number | undefined {
  const price = prices[usage.model] ?? prices[usage.model.replace(/-\d{8}$/, "")];
  if (!price || usage.usageKnown === false) return undefined;
  const writes5m = Math.max(0, usage.cacheWriteTokens - usage.cacheWrite1hTokens);
  return (
    (usage.inputTokens + writes5m * 1.25 + usage.cacheWrite1hTokens * 2) * price.inputPer1k +
    usage.cacheReadTokens * (price.cacheReadPer1k ?? price.inputPer1k * 0.1) +
    usage.outputTokens * price.outputPer1k
  ) / 1000;
}

/** SDK retries are disabled at call sites; the durable job owns visible retries. */
export async function measuredRequest(
  task: ArticleTask, call: () => Promise<Anthropic.Message>, measure?: MeasureAi,
  requestedModel = articleTask(task).model,
): Promise<Anthropic.Message> {
  const startedAt = Date.now();
  let response: Anthropic.Message;
  try { response = await call(); }
  catch (error) {
    await measure?.({
      task, model: requestedModel, promptVersion: articleTask(task).promptVersion,
      durationMs: Date.now() - startedAt, inputTokens: 0, outputTokens: 0,
      cacheReadTokens: 0, cacheWriteTokens: 0, cacheWrite1hTokens: 0,
      outcome: "request_failed_usage_unknown", usageKnown: false,
    });
    throw error;
  }
  await measureResponse(task, response, startedAt, measure);
  return response;
}
