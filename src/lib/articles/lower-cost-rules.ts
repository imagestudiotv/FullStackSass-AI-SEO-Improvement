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
