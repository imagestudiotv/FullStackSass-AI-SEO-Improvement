import { formatPrice } from "@/lib/billing-shared";
import { perMonthOfYear, planDisplayPrice } from "@/lib/billing/display-prices";
import type { OfferPlan } from "@/lib/billing/repget-offer";
import type { SaleTier } from "@/lib/i18n/plan-offer";

/**
 * The tiers ON SALE, in order (client, 2026-12-19). Launch is not one any more
 * (lib/plans/free-plan.ts RETIRED_FROM_SALE_TIERS): its words stay in
 * lib/i18n/pricing-page.ts for its subscribers' Billing. The pricing page, the
 * homepage and the start funnel's plan step all list these, so a plan added
 * here reaches each of them.
 */
export const ON_SALE_TIERS: readonly SaleTier[] = ["starter", "grow", "scale"];

export type CardPrices = {
  monthly: { regular: string; price: string };
  /** Per month, as the design quotes a yearly plan, with the year's total. Null without a yearly row. */
  yearly: { regular: string; price: string; total: string; regularTotal: string } | null;
};

/**
 * The figures on a plan card, from the plan's own rows (the prices checkout
 * charges). With the REPGET launch price, 40% off every payment as the design
 * shows it, and exactly what its coupon charges - through planDisplayPrice
 * (lib/billing/display-prices.ts), which Billing and the onboarding plan step
 * read too: EUR 99 -> 59 a month, and EUR 990 -> 590 a year, quoted as 49.17 a
 * month against 82.50. A price no coupon covers shows no discount, as checkout
 * gives none.
 */
export function cardPrices(monthly: OfferPlan, annual: OfferPlan | null, offer: boolean): CardPrices {
  const money = (cents: number) => formatPrice(cents, monthly.currency);
  const month = planDisplayPrice(monthly, offer);
  const result: CardPrices = {
    monthly: { regular: money(monthly.priceCents), price: money(month.chargedCents) },
    yearly: null,
  };
  if (annual) {
    const year = annual.priceCents;
    const charged = planDisplayPrice(annual, offer).chargedCents;
    result.yearly = {
      regular: money(perMonthOfYear(year)),
      price: money(perMonthOfYear(charged)),
      total: money(charged),
      regularTotal: money(year),
    };
  }
  return result;
}
