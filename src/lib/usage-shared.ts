/**
 * Usage types and constants that the client bundle may import.
 *
 * Kept apart from lib/usage.ts, which imports the database. A client component
 * importing UNLIMITED or LimitCheck from there drags the Postgres driver into
 * the browser build and fails the compile.
 */

/** Sentinel for "no limit applies". Infinity is not JSON-serialisable — it
 *  becomes null over the wire — so unlimited is represented explicitly. */
export const UNLIMITED = -1;

export type LimitCheck = {
  allowed: boolean;
  used: number;
  /** Plan limit, or UNLIMITED (-1) when the kind is metered but not capped. */
  limit: number;
  reason: string | null;
  /**
   * The website is on its free articles (lib/billing/free-articles.ts): the
   * article limit is those articles, and features beyond writing them wait
   * for the plan to start.
   */
  freeArticles?: boolean;
  /**
   * ...through PayPal, which cannot start the plan by itself after the last
   * free article: the customer starts it in Billing, or PayPal does when the
   * free days end.
   */
  paypalFreeArticles?: boolean;
  /**
   * The website is in its free trial (lib/plans/features.ts TRIAL_DAYS): the
   * article limit is the plan's monthly allowance pro-rated to the trial
   * (lib/usage.ts), counted from the trial's start.
   */
  trial?: boolean;
  /**
   * The website is on the Free plan (lib/plans/free-plan.ts): the limits are
   * FREE_PLAN's, over the UTC calendar month, and paid features need an
   * upgrade (lib/billing/entitled.ts).
   */
  free?: boolean;
  /**
   * The website has Grow for some days without paying (lib/plans/grants.ts):
   * the article limit is the plan's monthly allowance pro-rated to the period
   * and counted from its start.
   */
  granted?: boolean;
  /**
   * Articles only: the plan's MONTHLY allowance, even in the free trial, where
   * `limit` is pro-rated to it. Pacing and planning (the daily queue, the
   * calendar's cadence, the topic clusters) read this, so a trial runs at
   * the plan's daily pace; what may be written still stops at `limit`.
   */
  monthlyLimit?: number;
};
