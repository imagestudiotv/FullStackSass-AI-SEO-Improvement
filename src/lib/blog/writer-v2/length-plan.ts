import { ARTICLE_FORMATS, type ArticleFormat } from "@/lib/articles/format-plan";

/**
 * How long a post of the new blog writer is (Daniel, 2026-12-12: posts "read
 * long"; the house style asks every post for 3,400 words). The length fits
 * the topic: the planner reads the search intent, the kind of article the
 * searcher expects - the same formats the customer writer reads from the
 * search results (lib/articles/format-plan.ts ARTICLE_FORMATS) - and how wide
 * the question is, and this picks the words from those, never outside
 * 1,000 to 1,700 (Daniel, 22 Dec 2026: like the clients' articles, 1,500
 * words as standard, "the length will not be so long because no one reads
 * that much text"; it was 1,200 to 2,200).
 *
 * Pure: the planner's answer in, a number out, so it is tested without a model.
 */

export const SEARCH_INTENTS = ["informational", "commercial", "transactional", "navigational"] as const;
export type SearchIntent = (typeof SEARCH_INTENTS)[number];

/** How wide the question is: one narrow question, a usual topic, or a topic with many parts. */
export const TOPIC_SCOPES = ["narrow", "standard", "broad"] as const;
export type TopicScope = (typeof TOPIC_SCOPES)[number];

export { ARTICLE_FORMATS, type ArticleFormat };

export const LENGTH_LIMITS = { min: 1_000, max: 1_700 } as const;

/** H2 sections, FAQs: the same for every length. */
export const STRUCTURE = { h2: { min: 6, max: 8 }, faq: { min: 0, max: 4 } } as const;

/** The words a format usually needs, narrow to broad. */
const FORMAT_RANGE: Record<ArticleFormat, [number, number]> = {
  explainer: [1_000, 1_300],
  local_service: [1_000, 1_250],
  how_to: [1_100, 1_500],
  review: [1_150, 1_450],
  comparison: [1_250, 1_600],
  examples: [1_250, 1_700],
  guide: [1_300, 1_700],
};

/** A searcher who is choosing or buying wants the decision, not the background: a little shorter. */
const INTENT_FACTOR: Record<SearchIntent, number> = {
  informational: 1,
  commercial: 0.95,
  transactional: 0.85,
  navigational: 0.85,
};

const SCOPE_POSITION: Record<TopicScope, number> = { narrow: 0, standard: 0.5, broad: 1 };

export type LengthPlan = {
  /** The words the body is written to. */
  words: number;
  /** What the quality check accepts: 20% either side, never past the limits by more than that. */
  range: { min: number; max: number };
};

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T => typeof value === "string" && (list as readonly string[]).includes(value);

/** The planner's words, read defensively: anything unknown is the middle case. */
export function readLengthInputs(value: { intent?: unknown; format?: unknown; scope?: unknown }): { intent: SearchIntent; format: ArticleFormat; scope: TopicScope } {
  return {
    intent: isOneOf(SEARCH_INTENTS, value.intent) ? value.intent : "informational",
    format: isOneOf(ARTICLE_FORMATS, value.format) ? value.format : "guide",
    scope: isOneOf(TOPIC_SCOPES, value.scope) ? value.scope : "standard",
  };
}

/** The target length for this intent, format and scope: rounded to 50 words, within 1,000 to 1,700. */
export function targetLength(intent: SearchIntent, format: ArticleFormat, scope: TopicScope): LengthPlan {
  const [low, high] = FORMAT_RANGE[format] ?? FORMAT_RANGE.guide;
  const raw = (low + (high - low) * SCOPE_POSITION[scope]) * INTENT_FACTOR[intent];
  const words = Math.min(LENGTH_LIMITS.max, Math.max(LENGTH_LIMITS.min, Math.round(raw / 50) * 50));
  return { words, range: { min: Math.round(words * 0.8), max: Math.round(words * 1.2) } };
}
