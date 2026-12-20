/**
 * Free Grow periods: the numbers and the pure rules (docs/points.md). The
 * server side is grants.ts; the points that buy them are lib/points.
 */

import { trialAllowance } from "@/lib/billing/entitlement-period";

const DAY_MS = 24 * 60 * 60 * 1000;

export const GRANT_TIER = "grow";

/** credit_settings key: how many free Grow weeks points may buy in one UTC month, all members together. */
export const GROW_WEEKS_KEY = "free_grow_weeks_month";
/** Daniel, 19 Dec 2026: "at most 20 free Grow weeks a month in total". */
export const GROW_WEEKS_DEFAULT = 20;
export const GROW_WEEKS_MAX = 5000;

/** An administrator's gift: at most a year. */
export const GIFT_DAYS_MAX = 366;

/** The reminder comes this long before the end. */
export const ENDING_SOON_MS = 2 * DAY_MS;

/** Weeks a period counts as in the month's total: a month is 4 weeks, anything shorter its weeks rounded up. */
export function grantWeeks(days: number): number {
  if (days >= 28 && days <= 31) return 4;
  return Math.max(1, Math.ceil(days / 7));
}

/** A monthly amount of the plan for this many days, the way the free trial does it. */
export const grantAllowance = (monthly: number, days: number) => trialAllowance(monthly, days);

export function grantEnd(startsAt: Date, days: number): Date {
  return new Date(startsAt.getTime() + days * DAY_MS);
}

/** Whole days left, today included: 1 on the last day. */
export function grantDaysLeft(endsAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS));
}

export function endsSoon(endsAt: Date, now: Date): boolean {
  const left = endsAt.getTime() - now.getTime();
  return left > 0 && left <= ENDING_SOON_MS;
}

/** The first day of the next UTC month: when a used-up monthly total opens again. */
export function nextMonthStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}
