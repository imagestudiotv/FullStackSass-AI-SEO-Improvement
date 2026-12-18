import { cardPrices, ON_SALE_TIERS } from "@/app/(marketing)/pricing/prices";
import { formatPrice, type PlanRow } from "@/lib/billing-shared";
import { localePath, type Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { pricingPageCopy, type PerkItem } from "@/lib/i18n/pricing-page";
import { GROW_VISIBILITY_TIER } from "@/lib/plans/features";
import { freePlanDisplay, type FreePlanCounter } from "@/lib/plans/free-plan";

/** A figure in each billing period; the same twice where the switch does not change it. */
export type StartPeriods = { monthly: string; yearly: string };

/** One plan as the start funnel's last screen shows it: /pricing's card, in the funnel's look. */
export type StartPlanCard = {
  tier: string;
  /** The plan sign-up opens with (state.ts startSignUpHref): the card's own, or Grow's free trial on a full Free card, as /pricing links it. */
  signUpTier: string;
  name: string;
  tag: string | null;
  desc: string;
  /** "Most popular" on Grow, as on /pricing. */
  popular: string | null;
  /** The filled button: Free and Grow, the two /pricing colours in. */
  primary: boolean;
  /** Across the whole row: the Grow + Visibility bundle, which /pricing shows above the other plans. */
  wide: boolean;
  badge: string | null;
  /** Struck through while the REPGET offer is on, with its "regular price" label. */
  regular: (StartPeriods & { label: string }) | null;
  price: StartPeriods;
  perMonth: string;
  caption: StartPeriods | null;
  cta: string;
  ctaLabel: string | null;
  /** Under the button: the free trial, the direct purchase, or that Free is full. `**bold**` marked. */
  note: string | null;
  /** Free's places taken, with its bar; null when it could not be read. */
  counter: { text: string; label: string; taken: number; cap: number; percent: number } | null;
  includedLabel: string;
  /** `**bold**` marked. */
  features: string[];
  /** Greyed: what Free leaves to the paid plans. */
  locked: string[];
  /** Scale's visibility perks, the bundle's bonuses. */
  perksTitle: string | null;
  perks: PerkItem[];
};

export type StartPlans = {
  cards: StartPlanCard[];
  /** The Monthly / Yearly switch, while a card's price depends on it. */
  billing: { sectionLabel: string; label: string; monthly: string; yearly: string; saving: string } | null;
  /** /pricing's comparison table. */
  compare: { label: string; href: string };
};

/**
 * The plans /pricing shows, in its order, with its words and figures: the
 * Grow + Visibility bundle while it is on sale, Free (with its places left, or
 * full), then Grow and Scale (Daniel, 2026-12-18: "the exact plans we have
 * now", so a later change is made once).
 *
 * Every figure is read where pricing-view.tsx reads it: the plan rows
 * (listPlans, the prices checkout charges), cardPrices for the REPGET offer
 * and the yearly figures, ON_SALE_TIERS for the paid plans and their order,
 * freePlanDisplay for the Free card, and lib/i18n/pricing-page.ts for the
 * words. Nothing here names a price or a plan.
 */
export function startPlans(locale: Locale, plans: PlanRow[], offer: boolean, freeCounter: FreePlanCounter | null, freeFlow: boolean): StartPlans {
  const t = pricingPageCopy(locale);
  // As /pricing writes its figures (pricing-view.tsx).
  const number = (n: number) => n.toLocaleString(locale === "en" ? "en-IE" : locale);
  const both = (value: string): StartPeriods => ({ monthly: value, yearly: value });
  const monthly = new Map(plans.filter((plan) => plan.interval === "month").map((plan) => [plan.tier, plan]));
  const annual = new Map(plans.filter((plan) => plan.interval === "year").map((plan) => [plan.tier, plan]));
  const cards: StartPlanCard[] = [];

  const bundle = monthly.get(GROW_VISIBILITY_TIER);
  if (bundle) {
    const price = formatPrice(bundle.priceCents, bundle.currency);
    const figures = [bundle.articleLimit, bundle.socialPostLimit, bundle.keywordLimit];
    cards.push({
      tier: GROW_VISIBILITY_TIER,
      signUpTier: GROW_VISIBILITY_TIER,
      name: bundle.name,
      tag: t.bundle.flag,
      desc: t.bundle.lede,
      popular: null,
      primary: false,
      wide: true,
      badge: t.bundle.includes,
      regular: null,
      price: both(price),
      perMonth: t.bundle.perMonth,
      caption: null,
      cta: t.bundle.cta,
      ctaLabel: format(t.bundle.ctaLabel, { price }),
      note: `**${t.bundle.noteStrong}** ${format(t.bundle.note, { price })}`,
      counter: null,
      includedLabel: t.bundle.corePill,
      features: [...t.bundle.stats.map((stat, index) => `**${number(figures[index] ?? 0)} ${stat.strong}** · ${stat.small}`), ...t.bundle.coreFeatures],
      locked: [],
      perksTitle: t.bundle.bonusIntro,
      perks: [...t.bundle.bonuses],
    });
  }

  const free = freePlanDisplay(locale, freeCounter, freeFlow);
  const full = free.fullNote !== null;
  cards.push({
    tier: free.tier,
    signUpTier: full ? "grow" : free.tier,
    name: free.name,
    tag: null,
    desc: free.desc,
    popular: null,
    primary: true,
    wide: false,
    badge: free.badge,
    regular: null,
    price: both(free.price),
    perMonth: free.perMonth,
    caption: both(free.caption),
    cta: free.cta,
    ctaLabel: free.ctaLabel,
    note: free.fullNote,
    counter: free.counter ? { text: free.counter.text, label: free.counter.label, taken: free.counter.taken, cap: free.counter.cap, percent: free.counter.percent } : null,
    includedLabel: free.includedLabel,
    features: free.features,
    locked: free.locked,
    perksTitle: null,
    perks: [],
  });

  const tiers = ON_SALE_TIERS.filter((tier) => monthly.has(tier));
  for (const tier of tiers) {
    const plan = monthly.get(tier)!;
    const words = t.plans[tier];
    const prices = cardPrices(plan, annual.get(tier) ?? null, offer);
    const year = prices.yearly ?? { regular: prices.monthly.regular, price: prices.monthly.price, total: "", regularTotal: "" };
    const monthCaption = offer ? t.card.monthlyCaption : t.card.plainMonthlyCaption;
    const values = { articles: plan.articleLimit, posts: plan.socialPostLimit, terms: number(plan.keywordLimit) };
    cards.push({
      tier,
      signUpTier: tier,
      name: plan.name,
      tag: words.tag,
      desc: words.desc,
      popular: tier === "grow" ? t.card.popular : null,
      primary: tier === "grow",
      wide: false,
      badge: offer ? t.card.offerBadge : null,
      regular: offer ? { monthly: prices.monthly.regular, yearly: year.regular, label: t.card.wasLabel } : null,
      price: { monthly: prices.monthly.price, yearly: year.price },
      perMonth: t.card.perMonth,
      caption: {
        monthly: monthCaption,
        yearly: prices.yearly ? format(offer ? t.card.yearlyCaption : t.card.plainYearlyCaption, { price: year.total, regular: year.regularTotal }) : monthCaption,
      },
      cta: words.cta,
      ctaLabel: null,
      // The free trial every paid plan but the bundle starts with, in the pricing page's words ("3 days free · No charge today").
      note: `${t.trial.points[0]} · ${t.trial.points[2]}`,
      counter: null,
      includedLabel: words.includedLabel,
      features: words.features.map((feature) => format(feature, values)),
      locked: [],
      perksTitle: words.perks ? t.card.perksTitle : null,
      perks: words.perks ?? [],
    });
  }

  return {
    cards,
    billing:
      tiers.length > 0
        ? { sectionLabel: t.billing.sectionLabel, label: t.billing.label, monthly: t.billing.monthly, yearly: t.billing.yearly, saving: offer ? t.billing.saving : t.billing.savingPlain }
        : null,
    compare: { label: t.card.more, href: `${localePath(locale, "/pricing")}#compare` },
  };
}
