import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { PLAN_CARDS_COPY } from "@/lib/i18n/plan-cards";
import { planOfferCopy } from "@/lib/i18n/plan-offer";
import { pricingPageCopy, type PerkItem, type PricingTierId } from "@/lib/i18n/pricing-page";
import { GROW_VISIBILITY_TIER } from "@/lib/plans/features";
import { planFigures } from "@/lib/plans/offer";
import { IDEAS_PER_DAY } from "@/lib/video/formats";

/**
 * What a plan includes, as Billing's plan cards and the onboarding plan step
 * list it (Daniel, 2026-11-13: "add few more options to our checkout packages
 * once we added more features").
 *
 * THE PRICING PAGE'S OWN LISTS, in the reader's language
 * (lib/i18n/plan-offer.ts through pricing-page.ts): the articles, social posts
 * and search terms from the plan row (scripts/plan-catalog.mjs), the website,
 * the card's bullets, and Scale's visibility perks; for Grow + Visibility its
 * bundle card's figures, features and bonuses. So a plan reads the same before
 * and after sign-up, and a new line on /pricing reaches these screens too.
 *
 * Added here, because the pricing page does not say them: the videos and
 * carousels every plan can make from its daily ideas (each paid in credits,
 * lib/video), and - Billing only - the credits each month, which Billing
 * always listed.
 *
 * Null for a tier the pricing page does not describe (an older plan); the
 * screen then keeps its own lines. `**words**` are bold.
 */
export type PlanBenefits = {
  features: string[];
  /** The lines a short card shows first (Billing, 2026-11-24): the figures, then what makes the plan its own. All of them are in `features`. */
  highlights: string[];
  perks: PerkItem[];
};

export type BenefitPlan = {
  tier: string;
  articleLimit: number;
  socialPostLimit?: number | null;
  keywordLimit: number;
};

const PRICING_TIERS: readonly string[] = ["starter", "launch", "grow", "scale"] satisfies PricingTierId[];
/** The plan a plan on sale builds on. */
const BELOW: Readonly<Record<string, string>> = { grow: "Starter", scale: "Grow" };

export function planBenefits(plan: BenefitPlan, locale: Locale, extra: { creditsLine?: string | null } = {}): PlanBenefits | null {
  const page = pricingPageCopy(locale);
  const videos = format(PLAN_CARDS_COPY[locale].videos, { ideas: IDEAS_PER_DAY });
  const credits = extra.creditsLine ? [extra.creditsLine] : [];

  if (PRICING_TIERS.includes(plan.tier)) {
    const words = page.plans[plan.tier as PricingTierId];
    const values = planFigures(plan, locale);
    const lines = words.features.map((feature) => format(feature, values));
    // Grow has all of Starter and Scale all of Grow: said first, as the card's heading says it.
    const below = BELOW[plan.tier];
    const everything = below ? [format(planOfferCopy(locale).everything, { plan: below })] : [];
    const platform = [...everything, ...lines.slice(4)];
    // What makes the plan its own: Launch's old list names it last, the plans on sale first.
    const own = plan.tier === "launch" ? [lines[7], lines[6]] : platform.slice(0, 2);
    // The design's order: articles, posts, [videos], terms, website, [credits], then the platform.
    return {
      features: [...lines.slice(0, 2), videos, ...lines.slice(2, 4), ...credits, ...platform],
      highlights: [...lines.slice(0, 3), ...credits, videos, ...own].filter(Boolean),
      perks: words.perks ?? [],
    };
  }

  if (plan.tier === GROW_VISIBILITY_TIER) {
    const figures = [plan.articleLimit, plan.socialPostLimit ?? 0, plan.keywordLimit];
    const stats = page.bundle.stats.map((stat, index) => `**${formatNumber(figures[index], locale)} ${stat.strong}** · ${stat.small}`);
    return {
      features: [...stats.slice(0, 2), videos, ...stats.slice(2), ...credits, ...page.bundle.coreFeatures],
      // The three figures, [credits], [videos], AI Growth Copilot, publishing and the partner network.
      highlights: [...stats, ...credits, videos, ...[6, 1, 4].map((index) => page.bundle.coreFeatures[index])].filter(Boolean),
      perks: [...page.bundle.bonuses],
    };
  }

  return null;
}

/**
 * Whether the pricing page lists visibility perks (a RepGet blog feature,
 * social channels, an email spotlight) for this tier: the same lists as
 * planBenefits, so today Scale and the Grow + Visibility bundle, never Launch,
 * nor Grow since 2026-11-24 (Grow customers from before keep theirs by hand,
 * no code). The trial-ending email reads it, so a plan is not told of a perk its
 * card does not list (lib/email/lifecycle-copy.ts).
 */
export function planHasVisibilityPerks(tier: string | null | undefined): boolean {
  const page = pricingPageCopy("en");
  if (tier === GROW_VISIBILITY_TIER) return page.bundle.bonuses.length > 0;
  if (!tier || !PRICING_TIERS.includes(tier)) return false;
  return (page.plans[tier as PricingTierId].perks?.length ?? 0) > 0;
}
