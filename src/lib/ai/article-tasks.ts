import type Anthropic from "@anthropic-ai/sdk";
import { isServicePause } from "@/lib/spending/services";
import { batchRoute } from "./batch";
import { BATCH_PRICE_FACTOR } from "./batch-rules";
import { MODELS } from "./client";
import { QUICK_EFFORT, THINKING_ROOM } from "./thinking";

export type ArticleTask = "research_plan" | "source_selection" | "research" | "outline" | "body" | "evidence_check" | "evidence_correction" | "image_scene" | "body_scenes"
  | "format_classify" | "format_check" | "format_correction" | "visual_blocks" | "banner_text" | "length_correction";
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
  /** A full evidence correction made because its edits could not be used ("Lower-cost articles"): why. Kept in usage_events.metadata. */
  fallbackReason?: string;
  /** Answered through Claude's Message Batches API ("Half-price daily articles", lib/ai/batch.ts): billed at BATCH_PRICE_FACTOR. */
  batch?: boolean;
  /** That batch, so one answer is recorded once. */
  batchId?: string;
};
export type MeasureAi = (measurement: AiMeasurement) => Promise<void>;

/**
 * The model for every reasoning and writing step of a website on the quality
 * switch (lib/quality/switch.ts): the outline and body, choosing and reading
 * the sources, the evidence and format corrections, and the topic plan
 * (lib/keywords/cluster.ts, calendar.ts). Owner decision 2026-11-30: Opus 5.5
 * wherever Sonnet was used. Since 2026-12-01 every step of every website is
 * on Opus 5.5 (lib/ai/client.ts), so this equals MODELS.GENERATION; the
 * switch keeps naming its own writer.
 */
export const QUALITY_WRITER_MODEL = "claude-opus-5-5";

/**
 * Short sorting and labelling steps, once on Haiku: the lowest effort, and
 * room for the thinking Opus 5.5 always does (lib/ai/thinking.ts).
 */
const QUICK_TASKS: ReadonlySet<ArticleTask> = new Set(["research_plan", "image_scene", "body_scenes", "format_classify", "format_check", "visual_blocks", "banner_text"]);

/**
 * "Lower-cost articles" (lib/articles/lower-cost.ts): these steps run on this
 * model; the body (the article's text) and every full correction stay on the
 * writer's own. The outline is only the plan, so it is here (owner,
 * 2026-12-18), as are the short texts: the pictures' descriptions, the
 * banners' words and the graphic's plan, which keep their quick effort and
 * room. Sonnet thinks at "high" unless told otherwise, Opus at "medium", so
 * the effort is named. The evidence correction asks this model only for
 * edits: evidenceEditsRoute.
 */
export const LOWER_COST_MODEL = "claude-sonnet-5-5";
export const LOWER_COST_TASKS: ReadonlySet<ArticleTask> = new Set([
  "research_plan", "source_selection", "research", "evidence_check", "format_classify", "format_check",
  "outline", "image_scene", "body_scenes", "banner_text", "visual_blocks",
]);

/**
 * "Half-price daily articles" (lib/ai/batch.ts): in an article RepGet starts
 * by itself, after the website's first, these calls go through Claude's
 * Message Batches API at half price. The rest - the short labelling steps,
 * the format and its correction, the pictures' descriptions, the banners -
 * are made normally: little to save, and each batch can add hours.
 */
export const BATCH_TASKS: ReadonlySet<ArticleTask> = new Set([
  "research_plan", "source_selection", "research", "outline", "body", "evidence_check", "evidence_correction", "length_correction",
]);

/**
 * "Lower-cost articles": the evidence correction as a list of edits, on
 * LOWER_COST_MODEL (lib/articles/evidence-edits.ts). Its own prompt version,
 * so Admin > Content performance tells its cost apart; fallbackVersion marks
 * the full rewrite made when the edits could not be used.
 */
export function evidenceEditsRoute(options: { guarded?: boolean } = {}) {
  return {
    model: LOWER_COST_MODEL,
    // The edits are short; the rest is room for the thinking, and unused room costs nothing.
    maxTokens: 16000,
    effort: "medium" as const,
    promptVersion: `article-evidence_correction-edits1${options.guarded ? "-safe1" : ""}`,
  };
}

/** Before "-safe1", so the article meter (lib/articles/article-meter.ts) adds no second one. */
export const fallbackVersion = (promptVersion: string): string => promptVersion.replace(/(-safe1)?$/, "-fallback1$1");
/** The second request for the edits that could not be applied (lib/articles/evidence-correction.ts), also before "-safe1". */
export const editsRetryVersion = (promptVersion: string): string => promptVersion.replace(/(-safe1)?$/, "-retry1$1");

/**
 * Article experiments never change keyword research, GEO, or the marketing blog.
 *
 * Every step on Claude Opus 5.5 (owner decision 2026-12-01; the reasoning and
 * writing steps were on Sonnet 5 / 5.5, the short ones on Haiku 4.5).
 * `researched` no longer changes the model; it stays for the callers.
 *
 * `options.qualityV2`: the website is on the quality switch, so the reasoning
 * and writing steps default to QUALITY_WRITER_MODEL. An ARTICLE_MODEL_* value
 * still wins.
 *
 * `options.guarded`: the safer writer's prompts (lib/articles/article-guard.ts).
 * Same models and limits; its measurements are told apart by the prompt version.
 *
 * `options.lowerCost`: the website is on "Lower-cost articles" (LOWER_COST_TASKS).
 */
export function articleTask(task: ArticleTask, researched = false, options: { qualityV2?: boolean; guarded?: boolean; lowerCost?: boolean } = {}) {
  void researched;
  const writer = options.qualityV2 === true ? QUALITY_WRITER_MODEL : MODELS.GENERATION;
  const defaults = {
    research_plan: MODELS.EXTRACTION,
    // Matching a medium/method across ambiguous search results needs reasoning.
    source_selection: writer,
    // Relevance and factual scope require reasoning, not just extraction.
    research: writer,
    outline: writer,
    body: writer,
    // Evidence reasoning is not simple extraction: preserve platform/date scope.
    evidence_check: MODELS.GENERATION,
    evidence_correction: writer,
    image_scene: MODELS.EXTRACTION,
    body_scenes: MODELS.EXTRACTION,
    // The article's format from the search results, and whether it was delivered (lib/articles/format.ts): short, structured.
    format_classify: MODELS.EXTRACTION,
    format_check: MODELS.EXTRACTION,
    // A rewrite of the article itself: the writer's own model.
    format_correction: writer,
    // The graphic, map card and contact card (lib/articles/blocks/plan.ts): choosing among given facts, short.
    visual_blocks: MODELS.EXTRACTION,
    // The header and footer banners' words (lib/articles/blocks/banner-text.ts): four short lines.
    banner_text: MODELS.EXTRACTION,
    // One edit that brings a Free article inside its word limits (lib/articles/length-correction.ts): the writer's own model.
    length_correction: writer,
  };
  const quick = QUICK_TASKS.has(task);
  const cheaper = options.lowerCost === true && LOWER_COST_TASKS.has(task);
  const answerTokens = task === "research_plan" || task === "format_classify" ? 1000 : task === "outline" || task === "body" || task === "evidence_correction" || task === "evidence_check" || task === "format_correction" || task === "length_correction" ? 16000 : 4000;
  return {
    model: process.env[`ARTICLE_MODEL_${task.toUpperCase()}`]?.trim() || (cheaper ? LOWER_COST_MODEL : defaults[task]),
    maxTokens: answerTokens + (quick ? THINKING_ROOM : 0),
    /** QUICK_EFFORT for the short steps; otherwise the model's default, named on lower cost. Sent as output_config.effort. */
    effort: quick ? QUICK_EFFORT : cheaper ? ("medium" as const) : undefined,
    promptVersion: `article-${task}-${task === "body" ? "v10" : task === "evidence_check" || task === "outline" ? "v9" : task === "evidence_correction" ? "v7" : task === "research" || task === "research_plan" ? "v4" : task === "source_selection" ? "v2" : "v1"}${options.guarded ? "-safe1" : ""}`,
  };
}

export function articleModelExperiment(): boolean {
  return (["research_plan", "source_selection", "research", "outline", "body", "evidence_check", "evidence_correction", "image_scene", "body_scenes",
    "format_classify", "format_check", "format_correction", "visual_blocks", "banner_text", "length_correction"] as const)
    .some(task => Boolean(process.env[`ARTICLE_MODEL_${task.toUpperCase()}`]?.trim()));
}

/** Called before parsing, so refusals, truncated JSON and invalid outputs still count. */
export async function measureResponse(
  task: ArticleTask,
  response: Anthropic.Message,
  startedAt: number,
  measure?: MeasureAi,
  /** An answer from a batch: { batch: true, batchId }. */
  more: Pick<AiMeasurement, "batch" | "batchId"> = {},
) {
  const usage = response.usage;
  await measure?.({
    ...more,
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
  prices: Record<string, { inputPer1k: number; outputPer1k: number; cacheReadPer1k?: number; longPrompt?: { overTokens: number; inputPer1k: number; outputPer1k: number; cacheReadPer1k?: number } }>,
): number | undefined {
  const known = prices[usage.model] ?? prices[usage.model.replace(/-\d{8}$/, "")];
  if (!known || usage.usageKnown === false) return undefined;
  // A model dearer for a long prompt (lib/usage.ts) bills the whole call at those rates.
  const promptTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const price = known.longPrompt && promptTokens > known.longPrompt.overTokens ? known.longPrompt : known;
  const writes5m = Math.max(0, usage.cacheWriteTokens - usage.cacheWrite1hTokens);
  // A batched call is billed at a share of every token's price, the cache's included.
  return (usage.batch ? BATCH_PRICE_FACTOR : 1) * (
    (usage.inputTokens + writes5m * 1.25 + usage.cacheWrite1hTokens * 2) * price.inputPer1k +
    usage.cacheReadTokens * (price.cacheReadPer1k ?? price.inputPer1k * 0.1) +
    usage.outputTokens * price.outputPer1k
  ) / 1000;
}

/**
 * SDK retries are disabled at call sites; the durable job owns visible retries.
 *
 * Inside a step of a batched run (lib/ai/batch.ts), a BATCH_TASKS call goes
 * through its batch: the answer is recorded once, when it arrives, from its
 * own usage at the batch price; one made normally after all is recorded as
 * any other. Everywhere else `call` runs as it is.
 */
export async function measuredRequest(
  task: ArticleTask, call: () => Promise<Anthropic.Message>, measure?: MeasureAi,
  requestedModel = articleTask(task).model,
): Promise<Anthropic.Message> {
  const batch = BATCH_TASKS.has(task) ? batchRoute() : null;
  const startedAt = Date.now();
  let response: Anthropic.Message;
  try { response = batch ? await batch.request(call) : await call(); }
  catch (error) {
    // Refused by a limit (lib/spending): nothing was sent, so there is no cost to call unknown.
    if (isServicePause(error)) throw error;
    await measure?.({
      task, model: requestedModel, promptVersion: articleTask(task).promptVersion,
      durationMs: Date.now() - startedAt, inputTokens: 0, outputTokens: 0,
      cacheReadTokens: 0, cacheWriteTokens: 0, cacheWrite1hTokens: 0,
      outcome: "request_failed_usage_unknown", usageKnown: false,
    });
    throw error;
  }
  if (batch?.used) {
    if (!(await batch.recorded())) await measureResponse(task, response, batch.used.submittedAt, measure, { batch: true, batchId: batch.used.id });
    return response;
  }
  await measureResponse(task, response, startedAt, measure);
  return response;
}
