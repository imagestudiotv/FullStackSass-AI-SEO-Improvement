import { BADGE_GRACE_DAYS, PLAN_GRACE_DAYS } from "./config";
import type { DofollowSource } from "./links";

/**
 * Which source makes a profile's website link dofollow, from the facts
 * (Daniel, 2026-12-04): a paid plan (Grow, Scale, Grow + Visibility) first,
 * then a bought dofollow (EUR 4.99/year or EUR 24.99 forever), then the
 * RepGet badge on their site (checked weekly). Each source carries an end,
 * so a row nobody re-syncs still expires: the plan's period end plus
 * PLAN_GRACE_DAYS, the purchase's own end (none when forever), the last
 * badge check plus BADGE_GRACE_DAYS. Pure; lib/club/dofollow.ts stores it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type DofollowFacts = {
  /** A paid subscription is live for the website. */
  paid: boolean;
  /** Its current period's end, when the provider gave one. */
  periodEnd: Date | null;
  purchasedForever: boolean;
  purchasedUntil: Date | null;
  badgeOk: boolean;
  badgeCheckedAt: Date | null;
};

export type ResolvedDofollow = { source: DofollowSource; until: Date | null };

export function resolveDofollow(facts: DofollowFacts, now: Date = new Date()): ResolvedDofollow {
  if (facts.paid) {
    return { source: "plan", until: facts.periodEnd ? new Date(facts.periodEnd.getTime() + PLAN_GRACE_DAYS * DAY_MS) : null };
  }
  if (facts.purchasedForever) return { source: "purchase", until: null };
  if (facts.purchasedUntil && facts.purchasedUntil.getTime() > now.getTime()) return { source: "purchase", until: facts.purchasedUntil };
  if (facts.badgeOk && facts.badgeCheckedAt) {
    const until = new Date(facts.badgeCheckedAt.getTime() + BADGE_GRACE_DAYS * DAY_MS);
    if (until.getTime() > now.getTime()) return { source: "badge", until };
  }
  return { source: "none", until: null };
}

/** Same result? (So the sync writes only the rows that changed.) */
export function sameDofollow(a: ResolvedDofollow, b: { source: string; until: Date | null }): boolean {
  return a.source === b.source && (a.until?.getTime() ?? null) === (b.until?.getTime() ?? null);
}
