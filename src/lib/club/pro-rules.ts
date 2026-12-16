import { MEMBERSHIP_GRACE_DAYS, PRO_INCLUDED_TIERS } from "./pay-config";

/**
 * Whether a profile is Network Pro, from the facts (pure; lib/club/pro.ts
 * reads them). Pro comes, first to last, from:
 *  - "team": one of RepGet's own profiles;
 *  - "plan": its website's paid plan is a tier in PRO_INCLUDED_TIERS (Grow,
 *    Scale, Grow + Visibility - decision default, easy to change there);
 *  - "membership": a Network Pro membership (EUR 9/month or EUR 79/year)
 *    still running: a live status and its period end plus
 *    MEMBERSHIP_GRACE_DAYS ahead.
 * Only what is paid counts (Daniel, 12 Dec 2026: the "Business" label went
 * to trial accounts): a website subscription or a membership "active" or
 * "past_due" (the card retrying); "trialing" never counts, anywhere.
 *
 * `business` is the public mark ("Business" instead of "Website", first in
 * the directory, the businesses carousel): Pro that somebody pays for, or
 * RepGet's own. The free 7 days for 5 referrals (a membership of provider
 * "reward", fulfil.ts grantRewardMembership) are Pro in everything else, but
 * not a Business (Daniel, 16 Dec 2026).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Statuses that count as paid for Pro: a website subscription's or a membership's (Stripe's, and "active" for a prepaid PayPal interval). Never "trialing". */
export const PRO_PAID_STATUSES: readonly string[] = ["active", "past_due"];
/** Statuses a membership is live in (a purchase's own checks, lib/club/fulfil.ts, memberships.ts); Pro itself counts only PRO_PAID_STATUSES. */
export const LIVE_MEMBERSHIP_STATUSES: readonly string[] = ["active", "trialing", "past_due"];

export type ProSource = "team" | "plan" | "membership";

export type ProFacts = {
  team: boolean;
  /** The website's plan tier when its subscription is paid - active or past due, never a trial (null when none). */
  paidPlanTier: string | null;
  /** `provider` "reward" is the free reward; left out, the membership is a paid one. */
  memberships: { status: string; currentPeriodEnd: Date | null; provider?: string }[];
};

/** A membership's provider when it is the free reward, not a payment. */
export const REWARD_PROVIDER = "reward";

export type ProState = { pro: boolean; source: ProSource | null; until: Date | null; business: boolean };

/** A membership still counts for Pro: a paid status (never a trial), and an end (plus the grace) still ahead. A row with no end yet counts while paid. */
export function membershipLive(row: { status: string; currentPeriodEnd: Date | null }, now: Date): boolean {
  if (!PRO_PAID_STATUSES.includes(row.status)) return false;
  if (!row.currentPeriodEnd) return true;
  return row.currentPeriodEnd.getTime() + MEMBERSHIP_GRACE_DAYS * DAY_MS > now.getTime();
}

export function planIncludesPro(tier: string | null): boolean {
  return tier !== null && PRO_INCLUDED_TIERS.includes(tier);
}

export function resolvePro(facts: ProFacts, now: Date = new Date()): ProState {
  if (facts.team) return { pro: true, source: "team", until: null, business: true };
  if (planIncludesPro(facts.paidPlanTier)) return { pro: true, source: "plan", until: null, business: true };
  const live = facts.memberships.filter((row) => membershipLive(row, now));
  if (live.length === 0) return { pro: false, source: null, until: null, business: false };
  const ends = live.map((row) => row.currentPeriodEnd?.getTime() ?? Number.POSITIVE_INFINITY);
  const latest = Math.max(...ends);
  return { pro: true, source: "membership", until: Number.isFinite(latest) ? new Date(latest) : null, business: live.some((row) => row.provider !== REWARD_PROVIDER) };
}

/** Whole days left until `end` (rounded up, never negative): "Your free Pro reward ends in N days". */
export function daysLeft(end: Date | null, now: Date = new Date()): number {
  if (!end) return 0;
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY_MS));
}
