import type { ImageQuality } from "@/lib/images/pricing";

/**
 * What "Lower-cost articles" changes (the setting: lib/articles/lower-cost.ts;
 * the models: LOWER_COST_TASKS in lib/ai/article-tasks.ts). The number and the
 * kind of quality checks stay the same.
 */

/** Named for every article picture. Without the setting none is named, and the image model chooses (usually its dearest). */
export const LOWER_COST_IMAGE_QUALITY: ImageQuality = "medium";

/** Pictures of one article, the cover included. Never more than the website's own setting asks for. */
export const LOWER_COST_PICTURES = {
  free: 2,
  /** PENDING the client's answer. */
  paid: 4,
} as const;

/** Pictures inside the article on lower cost: the total without the cover, and never more than the website asks for. */
export function lowerCostBodyPictures(setting: number, free: boolean): number {
  return Math.min(setting, Math.max(0, (free ? LOWER_COST_PICTURES.free : LOWER_COST_PICTURES.paid) - 1));
}

/* ---------------- the estimate on Admin > Spending (lib/articles/article-budget.ts): guesses until articles are recorded */

/**
 * The share of evidence corrections on "Lower-cost articles" made again in full
 * on the writer's model (lib/articles/evidence-correction.ts),
 * because their edits could not be used. A guess of 1 in 5: the edits must keep
 * every heading, link, table and picture, so a finding that asks to remove
 * one (another seller's link, a source link) always comes to the full
 * correction. Replace it with the real share once Admin > Content performance
 * has "-fallback1" requests to compare with "-edits1" ones.
 */
export const EDITS_FALLBACK_SHARE = 0.2;

/**
 * The share of articles on "Lower-cost articles" still outside their word
 * limits after the firm instruction (lib/articles/article-length.ts), so
 * given the length correction. A guess of 3 in 10, to be replaced by the
 * recorded share. Without the setting a Free article is reckoned to need it
 * every time, as the recorded runs did, and a paid one has no limits.
 */
export const LENGTH_CORRECTION_SHARE = 0.3;
