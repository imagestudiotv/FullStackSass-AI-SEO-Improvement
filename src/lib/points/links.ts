import { feedPath, meetPath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";

/** Where the points box's tasks lead (components/points/points-panel.tsx). */
export type PointsLinks = { support: string; compose: string };

/**
 * "Upvote or follow 5 businesses" opens Meet Businesses, one business at a
 * time with Follow and Upvote under it (Daniel, 21 December 2026); its
 * follows and upvotes count like any other (lib/club/actions.ts onSupport).
 * "Write a post or a comment" opens the post form.
 */
export function pointsLinks(locale: Locale): PointsLinks {
  return { support: meetPath(locale), compose: feedPath(locale, { compose: 1 }) };
}
