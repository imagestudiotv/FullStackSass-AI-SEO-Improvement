import { planBadge } from "@/lib/admin/customer-activity-rules";

/**
 * Facts the Partner Network review shows about an article (client,
 * 2026-12-12): which of its website's articles it is and how many of them are
 * published ("3rd article · 2 published"), the website's plan ("Free",
 * "Trial · Grow", "Grow + Visibility"...), when it is due to be delivered, and
 * who approved it. The pure half; the SQL columns are in review-facts-sql.ts.
 */

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** "3rd article · 2 published". */
export function sequenceLabel(sequence: number, published: number): string {
  return `${ordinal(Math.max(1, sequence))} article · ${published} published`;
}

/** The website's plan in a word or two: Free, Trial · Grow, Grow, Grow + Visibility · past due, No plan. */
export function websitePlanLabel(facts: { subscriptionStatus: string | null; planName: string | null; onFree: boolean }): string {
  return planBadge({
    agency: false,
    onFree: facts.onFree,
    subscription: facts.subscriptionStatus ? { status: facts.subscriptionStatus, planName: facts.planName, tier: null } : null,
  }).label;
}

/**
 * Who approved, as the review page says it: an administrator by name (their
 * address when no name is known), and the first-article rule's older
 * approvals as "RepGet (automatic checks)", which is what they were.
 */
export function approverLabel(approvedBy: string | null, names: Map<string, string>, automaticActor: string): string | null {
  if (!approvedBy) return null;
  if (approvedBy === automaticActor) return automaticActor;
  return names.get(approvedBy.toLowerCase())?.trim() || approvedBy;
}

/** Within this many hours of its planned delivery (or past it), an article waiting for review is urgent. */
export const DUE_SOON_HOURS = 6;

/** Hours until delivery (negative: overdue), or null with no planned moment. */
export function hoursUntil(dueAt: Date | string | null, now: Date = new Date()): number | null {
  if (!dueAt) return null;
  const at = new Date(dueAt).getTime();
  if (!Number.isFinite(at)) return null;
  return (at - now.getTime()) / 3600_000;
}

/** The red marker on a waiting article: "due in 3h", "due now", "overdue 5h"; null when not within 6 hours. */
export function dueMarker(dueAt: Date | string | null, now: Date = new Date()): string | null {
  const hours = hoursUntil(dueAt, now);
  if (hours === null || hours > DUE_SOON_HOURS) return null;
  if (hours < -1) return `overdue ${Math.floor(-hours)}h`;
  if (hours < 1) return "due now";
  return `due in ${Math.floor(hours)}h`;
}
