import { usdText } from "@/lib/spending/usd";
import { costBasis, costBreakdown, costStage, type CostStage, type RecordedCost, type StageCost } from "./article-budget";

/**
 * What one article cost, from its recorded calls (usage_events rows with its
 * id), for the administrator's lists and pages. Pure: the rows come from
 * lib/admin/article-costs.ts.
 *
 * A call without a recorded cost is counted apart and never shown as $0, and
 * an article whose writing was not recorded is "not recorded", not free.
 */
export type ArticleCost = {
  /** Research, writing, checks and corrections. */
  words: StageCost;
  wordStages: Record<"research" | "writing" | "checks" | "corrections", StageCost>;
  images: StageCost;
  /** Pictures made for it, the ones replaced since included. */
  pictures: number;
  banners: StageCost;
  /** The banners' words (one small call) and the graphics' plan, inside `banners`. */
  bannerParts: { words: StageCost; graphics: StageCost };
  /**
   * Its banners use words saved from an earlier article ("Reuse article
   * banners", lib/articles/blocks/banner-reuse.ts): no call was made for them,
   * so none is recorded. Told by the article's article_banner_words row.
   */
  bannerWordsReused: boolean;
  /** Translations and the request to index its page. */
  other: StageCost;
  total: StageCost;
  /** Already inside the figures above: earlier or failed tries, and answers that could not be used. */
  wasted: StageCost;
  /** False: the calls that wrote it are not all here (it is older than the records, or was not written by RepGet). */
  complete: boolean;
};

const none = (): StageCost => ({ measuredUsd: 0, estimatedUsd: 0, unknownCalls: 0 });

export function addCosts(...parts: StageCost[]): StageCost {
  return parts.reduce(
    (sum, part) => ({ measuredUsd: sum.measuredUsd + part.measuredUsd, estimatedUsd: sum.estimatedUsd + part.estimatedUsd, unknownCalls: sum.unknownCalls + part.unknownCalls }),
    none(),
  );
}

export const knownUsd = (cost: StageCost): number => cost.measuredUsd + cost.estimatedUsd;

const WORD_STAGES = ["research", "writing", "checks", "corrections"] as const;
const IMAGES: ReadonlySet<string> = new Set(["article_header", "article_body_image", "article_header_regenerate", "article_header_publish"]);

const BANNER_WORDS = "article_banner_text";

/**
 * `current`: the article has a text, or is being written now. Otherwise everything spent on it was for nothing so far. Null: nothing is recorded.
 * `bannerWordsReused`: see ArticleCost.
 */
export function articleCost(rows: RecordedCost[], article: { id: string; current: boolean; bannerWordsReused?: boolean }): ArticleCost | null {
  const own = rows.filter((row) => row.articleId === article.id);
  if (own.length === 0) return null;
  const { stages, wasted } = costBreakdown(own, new Set(article.current ? [article.id] : []));
  const of = (stage: CostStage) => stages[stage] ?? none();
  const wordStages = { research: of("research"), writing: of("writing"), checks: of("checks"), corrections: of("corrections") };
  const words = addCosts(...WORD_STAGES.map((stage) => wordStages[stage]));
  // Setup is never recorded on an article; whatever has no name of its own is "other".
  const other = addCosts(of("other"), of("setup"));
  const banners = own.filter((row) => costStage(row.purpose) === "banners");
  const bannerPart = (part: RecordedCost[]) => costBreakdown(part, new Set()).stages.banners ?? none();
  return {
    words,
    wordStages,
    images: of("pictures"),
    banners: of("banners"),
    bannerParts: { words: bannerPart(banners.filter((row) => row.purpose === BANNER_WORDS)), graphics: bannerPart(banners.filter((row) => row.purpose !== BANNER_WORDS)) },
    bannerWordsReused: article.bannerWordsReused ?? false,
    other,
    wasted,
    pictures: own.filter((row) => row.purpose !== null && IMAGES.has(row.purpose) && costBasis(row) !== "unknown").length,
    total: addCosts(words, of("pictures"), of("banners"), other),
    complete: own.some((row) => row.purpose === "article_body"),
  };
}

/** "$1.32", or "about $0.53" when part of it is a fixed figure. Null: calls were made, and none has a recorded cost. */
export function costText(cost: StageCost): string | null {
  const usd = knownUsd(cost);
  if (usd === 0 && cost.unknownCalls > 0) return null;
  return cost.estimatedUsd > 0 ? `about ${usdText(usd)}` : usdText(usd);
}

/** The parts an article's price is split into; translations and the indexing request are "other". */
export type ArticlePart = "words" | "images" | "banners" | "other";

export function articlePart(purpose: string | null): ArticlePart {
  const stage = costStage(purpose);
  if (stage === "pictures") return "images";
  if (stage === "banners") return "banners";
  return (WORD_STAGES as readonly string[]).includes(stage) ? "words" : "other";
}
