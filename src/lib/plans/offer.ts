import { maxPromptsForTier } from "@/lib/geo/shared";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { planOfferCopy, type CompareKey, type SaleTier } from "@/lib/i18n/plan-offer";
import { GROW_VISIBILITY_TIER, STARTER_TIER } from "@/lib/plans/features";
import { STARTER_PLAN } from "@/lib/plans/starter";

/**
 * What each plan on sale includes, as facts: the figures of its row, and the
 * comparison table the pricing page, the homepage and Billing draw
 * (client, 2026-12-19, RepGet-Pricing-v4.html). Pure: the browser reads it too.
 *
 * EVERY LINE IS WHAT THE PRODUCT DOES. Where each one is kept true:
 * docs/plan-catalog.md, "The comparison table". Change both together.
 */

/** RepGet Impact projects a plan may have (Daniel, 2026-12-20). What the app enforces is lib/impact: keep the two equal. */
export const IMPACT_PROJECTS: Readonly<Record<string, number>> = { starter: 1, launch: 1, grow: 5, [GROW_VISIBILITY_TIER]: 5, scale: 20 };

export type OfferFigures = { tier: string; articleLimit: number; socialPostLimit?: number | null; keywordLimit: number };

/** The questions one AI visibility check asks on a plan. */
export function questionsFor(tier: string): number {
  return tier === STARTER_TIER ? STARTER_PLAN.visibilityQuestions : maxPromptsForTier(tier);
}

/** {articles}, {posts}, {terms} and {questions} for the plans' copy. */
export function planFigures(plan: OfferFigures, locale: Locale) {
  return {
    articles: formatNumber(plan.articleLimit, locale),
    posts: formatNumber(plan.socialPostLimit ?? 0, locale),
    terms: formatNumber(plan.keywordLimit, locale),
    questions: formatNumber(questionsFor(plan.tier), locale),
  };
}

/** A plan's bullets on its card, filled in. */
export function planBullets(plan: OfferFigures, locale: Locale): string[] {
  const t = planOfferCopy(locale);
  const bullets = plan.tier === GROW_VISIBILITY_TIER ? t.bundle.bullets : (t.tiers[plan.tier as SaleTier]?.bullets ?? []);
  const values = planFigures(plan, locale);
  return bullets.map((bullet) => format(bullet, values));
}

export type CompareValue = { kind: "text"; text: string } | { kind: "yes" } | { kind: "no" } | { kind: "priority" };

const YES: CompareValue = { kind: "yes" };
const NO: CompareValue = { kind: "no" };
const PRIORITY: CompareValue = { kind: "priority" };

/** The design's rows, in its order, without "Monthly price" (each screen quotes prices its own way); RepGet Impact after the growth reports. */
export const COMPARE_KEYS: readonly Exclude<CompareKey, "price">[] = [
  "articles",
  "posts",
  "terms",
  "websites",
  "copilot",
  "social",
  "cms",
  "scheduling",
  "audits",
  "meta",
  "visibility",
  "credits",
  "partners",
  "repurposing",
  "clustering",
  "calendar",
  "reports",
  "impact",
  "blog",
  "channels",
  "email",
  "custom",
];

/** One cell of the table, for any plan a customer can be on (Launch has what Grow has, at its own figures). */
export function compareValue(key: Exclude<CompareKey, "price">, plan: OfferFigures, locale: Locale): CompareValue {
  const t = planOfferCopy(locale).compare;
  const starter = plan.tier === STARTER_TIER;
  const text = (value: string): CompareValue => ({ kind: "text", text: value });
  const figures = planFigures(plan, locale);
  switch (key) {
    case "articles":
      return text(figures.articles);
    case "posts":
      return text(figures.posts);
    case "terms":
      return text(figures.terms);
    case "websites":
      return text("1");
    case "impact":
      return text(formatNumber(IMPACT_PROJECTS[plan.tier] ?? 1, locale));
    case "audits":
      return starter ? text(t.onePerMonth) : YES;
    case "visibility":
      return text(starter ? t.snapshot : plan.tier === "scale" ? format(t.weeklyUpTo, figures) : t.weekly);
    case "repurposing":
    case "clustering":
    case "calendar":
    case "reports":
      return starter ? NO : YES;
    // Done by the team by hand: with Scale first, and what Grow + Visibility is sold for.
    case "blog":
    case "channels":
    case "email":
      return plan.tier === "scale" ? PRIORITY : plan.tier === GROW_VISIBILITY_TIER ? YES : NO;
    case "custom":
      return plan.tier === "scale" ? YES : NO;
    default:
      return YES;
  }
}
