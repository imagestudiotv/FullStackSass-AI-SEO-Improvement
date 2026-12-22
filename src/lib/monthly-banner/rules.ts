/**
 * Which websites get a monthly banner, and which month it is (docs/monthly-banner.md). Pure, so the rules are tested
 * without a database; store.ts reads the facts (in SQL first, then each one again here) and applies them.
 *
 *  - an active website: on a paid plan, in a trial (a card or PayPal trial, or a free plan period granted by the
 *    team), or on Free with the owner's email confirmed (a Free account nobody confirmed is not "active");
 *  - a website of its own, not a social page or a share link (lib/opportunities/own-website.ts);
 *  - not already given this month's banner: ONE per website per calendar month (UTC). The unique index on
 *    (website_id, month) makes that true even when two runs meet.
 *  A website without a usable name or words is skipped when its banner is made (words.ts), not here.
 */

export type MonthlyPlan = "paid" | "trial" | "free" | "none";

export type MonthlyCandidate = {
  plan: MonthlyPlan;
  /** The owner confirmed their email address. */
  ownerConfirmed: boolean;
  /** lib/opportunities/own-website.ts isScannableWebsite. */
  ownWebsite: boolean;
  /** This month's banner exists already. */
  hasThisMonth: boolean;
};

export type MonthlyVerdict = { eligible: true } | { eligible: false; reason: "no_plan" | "free_unconfirmed" | "not_a_website" | "done_this_month" };

export function monthlyEligibility(candidate: MonthlyCandidate): MonthlyVerdict {
  if (!candidate.ownWebsite) return { eligible: false, reason: "not_a_website" };
  if (candidate.plan === "none") return { eligible: false, reason: "no_plan" };
  if (candidate.plan === "free" && !candidate.ownerConfirmed) return { eligible: false, reason: "free_unconfirmed" };
  if (candidate.hasThisMonth) return { eligible: false, reason: "done_this_month" };
  return { eligible: true };
}

/** The calendar month of a moment, UTC: "2027-01". */
export function monthOf(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** The first day of a month, UTC: for writing the month's name in the reader's language. */
export function monthStart(month: string): Date {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1, 1));
}

/** The cron: the 1st of every month, 09:00 UTC (inngest/functions/monthly-banner.ts). */
export const MONTHLY_CRON = "0 9 1 * *";

/** The banner's two sizes: the social one (X, LinkedIn, Facebook links) and the square one (Instagram, Facebook posts). */
export const BANNER_SIZES = {
  wide: { width: 1200, height: 675 },
  square: { width: 1080, height: 1080 },
} as const;

export type BannerSize = keyof typeof BANNER_SIZES;

export const isBannerSize = (value: unknown): value is BannerSize => value === "wide" || value === "square";
