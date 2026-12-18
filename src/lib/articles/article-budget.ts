import { BATCH_TASKS, estimatedAiCost, LOWER_COST_MODEL, LOWER_COST_TASKS, type ArticleTask } from "@/lib/ai/article-tasks";
import { BATCH_EXPECTED_FACTOR } from "@/lib/ai/batch-rules";
import { EDITS_FALLBACK_SHARE, LENGTH_CORRECTION_SHARE, LOWER_COST_IMAGE_QUALITY, lowerCostBodyPictures } from "@/lib/articles/lower-cost-rules";
import { OPENAI_IMAGE_PER_IMAGE_USD } from "@/lib/images/pricing";

/**
 * What an article costs RepGet, step by step, and which of those steps may be
 * left out when a Free website's AI budget is nearly used. Reads nothing: the
 * budget and the rows come from lib/articles/article-budget-server.ts.
 *
 * Two halves:
 *  - what WAS spent: usage_events rows sorted by stage, with measured,
 *    estimated and unknown costs kept apart (costBreakdown);
 *  - what a step WILL cost: the token counts in TOKENS at today's list
 *    prices (stepCostUsd), so a price change moves every answer here.
 *
 * It decides nothing about the limits themselves: those are
 * freePlanCostLimits (lib/plans/free-plan-server.ts), and every paid call is
 * still refused there once they are reached.
 */

type Prices = Parameters<typeof estimatedAiCost>[1];

// ---------------------------------------------------------------- what was spent

export type CostStage = "setup" | "research" | "writing" | "checks" | "corrections" | "pictures" | "banners" | "other";
/** measured: billed, or real token counts at list price. estimated: a fixed figure. unknown: no cost recorded. */
export type CostBasis = "measured" | "estimated" | "unknown";

const STAGE_OF: Record<string, CostStage> = {
  onboarding_extraction: "setup", onboarding_google_view: "setup", onboarding_site_profile: "setup", profile_from_signals: "setup",
  keyword_seeds: "setup", keyword_research: "setup", keyword_clustering: "setup", keyword_intent: "setup", keyword_fit: "setup",
  topic_fit: "setup", calendar_planning: "setup", title_language_retry: "setup",
  article_research_plan: "research", article_research_search: "research", article_source_selection: "research", article_research: "research",
  article_format_search: "research", article_format_classify: "research",
  article_outline: "writing", article_body: "writing",
  article_evidence_check: "checks", article_format_check: "checks",
  article_evidence_correction: "corrections", article_format_correction: "corrections", article_length_correction: "corrections",
  article_image_scene: "pictures", article_body_scenes: "pictures", article_header: "pictures", article_body_image: "pictures",
  article_header_regenerate: "pictures", article_header_publish: "pictures",
  article_visual_blocks: "banners", article_banner_text: "banners",
};

/** A new website's analysis and topics: no article's own cost. */
export const SETUP_PURPOSES = Object.keys(STAGE_OF).filter((purpose) => STAGE_OF[purpose] === "setup");

/** Recorded from a fixed figure, not from the provider's answer (lib/seo, lib/keywords, lib/onboarding). */
const FIXED_FIGURES = new Set(["onboarding_extraction", "profile_from_signals", "keyword_seeds", "keyword_research", "keyword_clustering", "calendar_planning"]);

export type RecordedCost = {
  purpose: string | null;
  costUsd: number | null;
  /** usage_events.metadata.costBasis, where the caller records it. */
  costBasis?: string | null;
  /** The model's stop reason. */
  outcome?: string | null;
  articleId?: string | null;
  runId?: string | null;
  at: Date;
};

export function costStage(purpose: string | null): CostStage {
  return (purpose && STAGE_OF[purpose]) || "other";
}

export function costBasis(row: Pick<RecordedCost, "purpose" | "costUsd" | "costBasis">): CostBasis {
  if (row.costUsd === null || row.costBasis === "unknown") return "unknown";
  if (row.costBasis) return "measured";
  // A picture without usage in its answer is recorded at exactly one of the per-image figures (lib/images/pricing.ts).
  if (costStage(row.purpose) === "pictures") return Object.values(OPENAI_IMAGE_PER_IMAGE_USD).includes(row.costUsd) ? "estimated" : "measured";
  return row.purpose && !FIXED_FIGURES.has(row.purpose) && row.purpose in STAGE_OF ? "measured" : "estimated";
}

export type StageCost = { measuredUsd: number; estimatedUsd: number; unknownCalls: number };
export type CostBreakdown = {
  stages: Partial<Record<CostStage, StageCost>>;
  /** Already inside `stages`: calls whose result no delivered article uses. */
  wasted: StageCost;
};

const emptyCost = (): StageCost => ({ measuredUsd: 0, estimatedUsd: 0, unknownCalls: 0 });

/**
 * Recorded costs by stage. `delivered` holds the articles that were saved.
 *
 * Wasted: every call of an article never delivered, the calls before the last
 * run of one that was, and an answer cut off or declined. Pictures record no
 * run, so they are placed by time.
 */
export function costBreakdown(rows: RecordedCost[], delivered: ReadonlySet<string>): CostBreakdown {
  const ordered = [...rows].sort((a, b) => a.at.getTime() - b.at.getTime());
  const lastRun = new Map<string, string>();
  for (const row of ordered) if (row.articleId && row.runId) lastRun.set(row.articleId, row.runId);
  const lastRunFrom = new Map<string, number>();
  for (const row of ordered) {
    if (row.articleId && row.runId && row.runId === lastRun.get(row.articleId) && !lastRunFrom.has(row.articleId)) lastRunFrom.set(row.articleId, row.at.getTime());
  }

  const result: CostBreakdown = { stages: {}, wasted: emptyCost() };
  const add = (to: StageCost, row: RecordedCost) => {
    const basis = costBasis(row);
    if (basis === "unknown") to.unknownCalls += 1;
    else if (basis === "measured") to.measuredUsd += row.costUsd ?? 0;
    else to.estimatedUsd += row.costUsd ?? 0;
  };
  for (const row of ordered) {
    add((result.stages[costStage(row.purpose)] ??= emptyCost()), row);
    const unusable = row.outcome === "max_tokens" || row.outcome === "refusal" || row.outcome === "request_failed_usage_unknown";
    const replaced = Boolean(row.articleId) && (!delivered.has(row.articleId!) || row.at.getTime() < (lastRunFrom.get(row.articleId!) ?? 0));
    if (unusable || replaced) add(result.wasted, row);
  }
  return result;
}

// ---------------------------------------------------------------- what a step will cost

/**
 * Tokens of one call, in and out (thinking is billed as output).
 *
 * The five marked "recorded" are the rounded averages of nine full test runs
 * on 2026-12-01. The others have no recorded run yet and are reckoned from
 * what the prompt carries (the draft is about 7,000 tokens, the sources and
 * the brief about 5,000): replace them once costBreakdown has real rows.
 */
const TOKENS: Record<ArticleTask, [input: number, output: number]> = {
  format_classify: [2000, 20], // recorded
  outline: [4500, 3500], // recorded
  body: [6700, 6900], // recorded
  format_check: [6000, 25], // recorded
  image_scene: [2700, 350], // recorded
  research_plan: [2000, 400],
  source_selection: [6000, 1500],
  research: [12000, 3000],
  evidence_check: [12000, 3000],
  evidence_correction: [13000, 7500],
  format_correction: [9000, 7500],
  body_scenes: [4000, 700],
  visual_blocks: [5000, 700],
  banner_text: [2500, 300],
  length_correction: [8000, 4000],
};

/** Analysis and topics of a new website: the average of the same nine runs (the dearest was $0.66). */
export const SETUP_USD = 0.53;
const SEARCH_USD = 0.006;
/** The article pictures name no quality, so one without usage is recorded as the dearest. */
const pictureUsd = (rates: Pick<CostRates, "lowerCost">): number => OPENAI_IMAGE_PER_IMAGE_USD[rates.lowerCost ? LOWER_COST_IMAGE_QUALITY : "high"];

/**
 * "Lower-cost articles": the evidence correction asks the cheaper model only
 * for edits (lib/articles/evidence-edits.ts). Reckoned, not recorded yet: the
 * same material in as the full correction, and a short list of edits out,
 * with its thinking at medium effort, instead of the whole article.
 */
const EVIDENCE_EDITS_TOKENS: [input: number, output: number] = [13000, 2000];

/**
 * `lowerCost`: the article is on "Lower-cost articles": LOWER_COST_TASKS on the cheaper model, the evidence correction as edits, and its pictures name a quality.
 * `batched`: on "Half-price daily articles": BATCH_TASKS at the batch price, with BATCH_FALLBACK_SHARE of them made normally after all (BATCH_EXPECTED_FACTOR).
 */
export type CostRates = { prices: Prices; model: string; lowerCost?: boolean; batched?: boolean };

function callUsd(task: ArticleTask, model: string, [inputTokens, outputTokens]: [number, number], prices: Prices): number {
  const usd = estimatedAiCost({ task, model, promptVersion: "", durationMs: 0, inputTokens, outputTokens, cacheReadTokens: 0, cacheWriteTokens: 0, cacheWrite1hTokens: 0, outcome: "" }, prices);
  // An unpriced model has no forecast: better no answer than an article that looks free.
  if (usd === undefined) throw new Error(`No price for ${model}`);
  return usd;
}

export function stepCostUsd(task: ArticleTask, rates: CostRates): number {
  const { prices, model: writer, lowerCost } = rates;
  const share = rates.batched && BATCH_TASKS.has(task) ? BATCH_EXPECTED_FACTOR : 1;
  if (lowerCost && task === "evidence_correction") {
    return share * (callUsd(task, LOWER_COST_MODEL, EVIDENCE_EDITS_TOKENS, prices) + EDITS_FALLBACK_SHARE * callUsd(task, writer, TOKENS[task], prices));
  }
  return share * callUsd(task, lowerCost && LOWER_COST_TASKS.has(task) ? LOWER_COST_MODEL : writer, TOKENS[task], prices);
}

export type ArticleShape = {
  /** Corrections after the evidence check (0-2); each is followed by another check. */
  corrections: number;
  bodyPictures: number;
  banners: boolean;
  /** The one edit that brings an article inside its word limits: always (true), never, or in this share of articles (0-1). */
  lengthCorrection?: boolean | number;
};

/** One guarded article: research, writing, checks, its cover, and the shape's extras. Offers and the last local checks cost no AI. */
export function guardedArticleUsd(shape: ArticleShape, rates: CostRates): number {
  const step = (task: ArticleTask) => stepCostUsd(task, rates);
  return (
    step("research_plan") + 3 * SEARCH_USD + step("source_selection") + step("research") +
    SEARCH_USD + step("format_classify") + step("outline") + step("body") + step("format_check") +
    step("evidence_check") + shape.corrections * (step("evidence_correction") + step("evidence_check")) +
    (shape.lengthCorrection ? Number(shape.lengthCorrection) * step("length_correction") : 0) +
    step("image_scene") + pictureUsd(rates) +
    (shape.bodyPictures > 0 ? step("body_scenes") + shape.bodyPictures * pictureUsd(rates) : 0) +
    (shape.banners ? step("banner_text") : 0)
  );
}

/** `batchedUsd`: on lower cost AND "Half-price daily articles" - a scheduled article after the website's first. */
export type LowerCostEstimate = Record<"paid" | "free", { usualUsd: number; lowerUsd: number; batchedUsd: number; pictures: { usual: number; lower: number } }>;

/** Pictures inside an article when the website changed nothing (websites.body_images). */
const USUAL_BODY_PICTURES = 3;

/**
 * One article as now and on "Lower-cost articles", both with one correction,
 * banners and the website's usual pictures. As now, a Free article has the
 * length correction and a paid one none; on lower cost both have limits, and
 * the correction in LENGTH_CORRECTION_SHARE of articles.
 */
export function lowerCostEstimate(rates: Omit<CostRates, "lowerCost">): LowerCostEstimate {
  const one = (free: boolean) => {
    const shape = { corrections: 1, banners: true };
    const lower = lowerCostBodyPictures(USUAL_BODY_PICTURES, free);
    const lowerShape = { ...shape, lengthCorrection: LENGTH_CORRECTION_SHARE, bodyPictures: lower };
    return {
      usualUsd: guardedArticleUsd({ ...shape, lengthCorrection: free, bodyPictures: USUAL_BODY_PICTURES }, rates),
      lowerUsd: guardedArticleUsd(lowerShape, { ...rates, lowerCost: true }),
      batchedUsd: guardedArticleUsd(lowerShape, { ...rates, lowerCost: true, batched: true }),
      pictures: { usual: USUAL_BODY_PICTURES + 1, lower: lower + 1 },
    };
  };
  return { paid: one(false), free: one(true) };
}

/** Whether a new Free website's setup and `articles` articles fit under its monthly cap, and how many would. */
export function freeMonthForecast(input: { capUsd: number; articleUsd: number; articles: number; setupUsd?: number }) {
  const setupUsd = input.setupUsd ?? SETUP_USD;
  const totalUsd = setupUsd + input.articles * input.articleUsd;
  return { totalUsd, fits: totalUsd <= input.capUsd, articlesThatFit: Math.max(0, Math.floor((input.capUsd - setupUsd) / input.articleUsd)) };
}

// ---------------------------------------------------------------- what may be left out

/** Paid work an article is complete without. Everything else - research, writing, the checks, the first correction, the cover - is essential. */
export type OptionalWork = "second_correction" | "body_pictures" | "body_picture" | "article_graphic" | "banner_words";

/** Kept free on top, as a call costs a little more or less than reckoned. */
const MARGIN_USD = 0.03;

/**
 * Whether optional work fits: what is left covers it AND the essential steps
 * of this article that come after it in the job. Only the second correction
 * has any (the cover); the rest run once the article is written and checked.
 *
 * A second correction changes the text, so it is never asked for without the
 * check after it. "body_pictures" is the step that describes them all: not
 * worth paying for unless at least one can then be made.
 */
export function optionalWorkFits(work: OptionalWork, leftUsd: number, rates: CostRates): boolean {
  const step = (task: ArticleTask) => stepCostUsd(task, rates);
  const needs: Record<OptionalWork, () => number> = {
    second_correction: () => step("evidence_correction") + step("evidence_check") + step("image_scene") + pictureUsd(rates),
    body_pictures: () => step("body_scenes") + pictureUsd(rates),
    body_picture: () => pictureUsd(rates),
    article_graphic: () => step("visual_blocks"),
    banner_words: () => step("banner_text"),
  };
  return leftUsd >= needs[work]() + MARGIN_USD;
}
