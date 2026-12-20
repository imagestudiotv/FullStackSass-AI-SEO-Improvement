import { STARTER_TIER } from "@/lib/plans/features";

/**
 * What Starter has less of than the other plans (client, 2026-12-19,
 * RepGet-Pricing-v4.html), beyond the figures of its row
 * (scripts/plan-catalog.mjs). One place, read by the checks on the server, the
 * jobs and the screens, so the pricing page cannot say one thing and the
 * product do another.
 *
 *  - auditsPerMonth, visibilityChecksPerMonth: in a UTC calendar month, as
 *    Free's are. The weekly AI visibility run takes the month's check when the
 *    customer has not.
 *  - visibilityQuestions: the design states none for Starter (Grow 20, Scale
 *    50): half of Grow's.
 *  - LOCKED_ON_STARTER: the lines the design's table marks "not included" that
 *    the product can hold back. The visibility perks and custom feature
 *    requests are done by the team by hand, so there is nothing to lock.
 *
 * Pure: the browser bundle reads it too. Whether a website IS on Starter now:
 * lib/usage.ts isStarterWebsite.
 */
export const STARTER_PLAN = {
  auditsPerMonth: 1,
  visibilityChecksPerMonth: 1,
  visibilityQuestions: 10,
} as const;

/** The catalog version Starter's row is in. Version 1 had another "starter" (EUR 1, withdrawn): its subscribers keep what they bought. */
const STARTER_SINCE_CATALOG = 2;

/** Whether a plan row is the Starter sold since 2026-12-19. */
export function isStarterPlan(plan: { tier: string | null; catalogVersion: number | null } | null | undefined): boolean {
  return plan?.tier === STARTER_TIER && (plan.catalogVersion ?? 0) >= STARTER_SINCE_CATALOG;
}

/** Parts of the product Starter does not include, each locked where it is used. */
export const LOCKED_ON_STARTER = ["repurposing", "clustering", "calendar", "reports"] as const;
export type StarterLock = (typeof LOCKED_ON_STARTER)[number];
