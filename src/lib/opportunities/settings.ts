import { isDeepKind } from "./deep/kinds";
import { MIN_WEBSITE_AGE_DAYS } from "./eligibility";
import { OPPORTUNITY_KINDS, type OpportunityKind } from "./shared";

/**
 * The administrators' settings for website improvement opportunities (Admin ->
 * Opportunities), stored without a migration as credit_settings rows, like the
 * free tools' switches (lib/tools/tool-tracking.ts):
 *
 *   opportunities:enabled          1 on, 0 off. NO ROW IS OFF: nothing runs,
 *                                  nothing shows, until an administrator says so.
 *   opportunities:automatic        1: the daily job looks at customers' websites
 *                                  and sends the weekly emails. NO ROW IS OFF:
 *                                  only websites an administrator picks are
 *                                  looked at, so new work is tried on our own first.
 *   opportunities:kind:<kind>      0 switches one kind off. No row is on - but
 *                                  OFF for the deeper checks (deep/kinds.ts),
 *                                  which are tried with test scans first.
 *   opportunities:price:<kind>     The fixed price shown, in whole euros. No row
 *                                  (or 0) hides the price.
 *   opportunities:days:<kind>      "delivered in N days" beside the price.
 *   opportunities:daily_limit      Websites looked at per day. Default 20.
 *   opportunities:min_age_days     Days after a website was added before its
 *                                  first scan. Default 2; 0 is the same day.
 *   opportunities:run_cap_cents    The most one run may cost (screenshots + AI),
 *                                  in US cents. Default 60.
 *   opportunities:optout:<site>    1: the owner said "stop suggestions" for
 *                                  this website.
 *
 * Plain functions over rows here, so a test needs no database; the reads are
 * in service.ts.
 */

export const SETTING_PREFIX = "opportunities:";
export const ENABLED_KEY = "opportunities:enabled";
export const AUTOMATIC_KEY = "opportunities:automatic";
export const DAILY_LIMIT_KEY = "opportunities:daily_limit";
export const MIN_AGE_KEY = "opportunities:min_age_days";
export const RUN_CAP_KEY = "opportunities:run_cap_cents";
export const kindKey = (kind: OpportunityKind) => `opportunities:kind:${kind}`;
export const priceKey = (kind: OpportunityKind) => `opportunities:price:${kind}`;
export const daysKey = (kind: OpportunityKind) => `opportunities:days:${kind}`;
export const optOutKey = (websiteId: string) => `opportunities:optout:${websiteId}`;

export const DEFAULT_DAILY_LIMIT = 20;
export const DEFAULT_RUN_CAP_CENTS = 60;
export const MAX_DAILY_LIMIT = 1000;
export const MAX_MIN_AGE_DAYS = 60;
export const MAX_PRICE_EUROS = 100_000;
export const MAX_DAYS = 365;
export const MAX_RUN_CAP_CENTS = 1000;

export type OpportunitySettings = {
  enabled: boolean;
  /** The daily job scans and emails customers by itself. */
  automatic: boolean;
  kinds: Record<OpportunityKind, boolean>;
  prices: Record<OpportunityKind, { euros: number; days: number | null } | null>;
  dailyLimit: number;
  minAgeDays: number;
  runCapCents: number;
};

export function settingsFromRows(rows: { key: string; value: number }[]): OpportunitySettings {
  const map = new Map(rows.map((row) => [row.key, row.value]));
  const kinds = {} as OpportunitySettings["kinds"];
  const prices = {} as OpportunitySettings["prices"];
  for (const kind of OPPORTUNITY_KINDS) {
    kinds[kind] = (map.get(kindKey(kind)) ?? (isDeepKind(kind) ? 0 : 1)) > 0;
    const euros = map.get(priceKey(kind)) ?? 0;
    const days = map.get(daysKey(kind)) ?? 0;
    prices[kind] = euros > 0 ? { euros, days: days > 0 ? days : null } : null;
  }
  const limit = map.get(DAILY_LIMIT_KEY);
  const minAge = map.get(MIN_AGE_KEY);
  const cap = map.get(RUN_CAP_KEY);
  return {
    enabled: (map.get(ENABLED_KEY) ?? 0) > 0,
    automatic: (map.get(AUTOMATIC_KEY) ?? 0) > 0,
    kinds,
    prices,
    dailyLimit: limit === undefined ? DEFAULT_DAILY_LIMIT : Math.min(MAX_DAILY_LIMIT, limit),
    minAgeDays: minAge === undefined ? MIN_WEBSITE_AGE_DAYS : Math.min(MAX_MIN_AGE_DAYS, Math.max(0, minAge)),
    runCapCents: cap === undefined ? DEFAULT_RUN_CAP_CENTS : Math.min(MAX_RUN_CAP_CENTS, cap),
  };
}
