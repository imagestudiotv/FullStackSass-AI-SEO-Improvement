import type { PlanRow } from "@/lib/billing-shared";
import type { BillingPlansCopy } from "@/lib/i18n/billing-plans";
import type { Locale } from "@/lib/i18n/config";
import { formatNumber } from "@/lib/i18n/format";
import { planOfferCopy } from "@/lib/i18n/plan-offer";
import { isDirectPurchaseTier } from "@/lib/plans/features";
import { COMPARE_KEYS, compareValue } from "@/lib/plans/offer";

/**
 * Billing's comparison table: the pricing page's own rows and words
 * (lib/plans/offer.ts, lib/i18n/plan-offer.ts), for the plans on sale here,
 * with the credits and the videos that only this screen lists.
 */
export type CompareCell = { kind: "text"; text: string } | { kind: "yes" } | { kind: "no" };

export type CompareRow = {
  key: string;
  label: string;
  help?: string;
  cells: CompareCell[];
  /** Only with the complete comparison. */
  extra: boolean;
};

/**
 * The cards' order (Daniel's designs): Starter, Grow, Grow + Visibility,
 * Scale. The bundle goes right after Grow, the plan it builds on; tiers keep
 * their own order.
 */
export function orderPlans<T extends Pick<PlanRow, "tier" | "sortOrder">>(plans: T[]): T[] {
  const tiers = plans.filter((plan) => !isDirectPurchaseTier(plan.tier)).sort((a, b) => a.sortOrder - b.sortOrder);
  const bundles = plans.filter((plan) => isDirectPurchaseTier(plan.tier)).sort((a, b) => a.sortOrder - b.sortOrder);
  const after = tiers.findIndex((plan) => plan.tier === "grow") + 1 || 1;
  return [...tiers.slice(0, after), ...bundles, ...tiers.slice(after)];
}

/** Shown before "Show all": the figures. */
const FIRST = ["articles", "posts", "terms", "monthlyCredits", "websites"];

export function planCompareRows(plans: PlanRow[], locale: Locale, copy: BillingPlansCopy, unlimited: string): CompareRow[] {
  const words = planOfferCopy(locale).compare;
  const limits: Record<string, (plan: PlanRow) => number> = {
    articles: (plan) => plan.articleLimit,
    posts: (plan) => plan.socialPostLimit ?? 0,
    terms: (plan) => plan.keywordLimit,
  };
  const rows = COMPARE_KEYS.map(
    (key): CompareRow => ({
      key,
      label: words.rows[key].label,
      help: words.rows[key].sub,
      cells: plans.map((plan): CompareCell => {
        if (limits[key] && limits[key](plan) < 0) return { kind: "text", text: unlimited };
        const value = compareValue(key, plan, locale);
        return value.kind === "priority" ? { kind: "text", text: words.priority } : value;
      }),
      extra: !FIRST.includes(key),
    }),
  );
  const own = (key: string, label: string, cell: (plan: PlanRow) => CompareCell): CompareRow => ({ key, label, cells: plans.map(cell), extra: !FIRST.includes(key) });
  rows.splice(3, 0, own("monthlyCredits", copy.monthlyCredits, (plan) => ({ kind: "text", text: plan.monthlyCredits < 0 ? unlimited : formatNumber(plan.monthlyCredits, locale) })));
  rows.splice(rows.findIndex((row) => row.key === "social") + 1, 0, own("videos", copy.videos, () => ({ kind: "yes" })));
  return rows;
}
