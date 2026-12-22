import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { listPlans } from "@/lib/billing";
import { repgetOfferEnabled } from "@/lib/billing/repget-offer";
import { localePath, type Locale } from "@/lib/i18n/config";
import { PLAN_FUNNEL_COPY } from "@/lib/i18n/dec22-plan-funnel";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { CASE_STUDY_PATH, IMAGE_STUDIO } from "@/lib/marketing/case-study-image-studio";

import { startPlans } from "../start/start-plans";
import { PlanFlow, type PlanContent } from "./plan-flow";
import { sampleCalendar, stepAddress, stepFromSegments, weekdayNames } from "./plan-logic";

/** For campaigns only: never indexed, in no menu and not in the sitemap (its path is private in lib/i18n/config.ts), as /start. */
export function planMetadata(locale: Locale): Metadata {
  const t = PLAN_FUNNEL_COPY[locale];
  return { title: { absolute: t.metaTitle }, description: t.metaDescription, robots: { index: false, follow: false } };
}

/**
 * Image Studio's figures as Daniel's design gives them (Google Search
 * Console, 28 days, report dated 2 December 2026).
 * AWAITING DANIEL'S CONFIRMATION OF THE BEFORE FIGURES: the "after" ones are
 * the published report's (lib/marketing/case-study-image-studio.ts: 665
 * clicks, 56,800 impressions); the "before" ones (283, 18,059) are only in
 * the design. Change them here, once.
 */
export const PLAN_CASE_STUDY = {
  days: 28,
  reported: "2026-12-02",
  visits: { before: 283, after: 665 },
  impressions: { before: 18059, after: 56800 },
} as const;

/** A figure's rise, rounded, as the design shows it (+134%). */
export function rise(before: number, after: number): number {
  return Math.round(((after - before) / before) * 100);
}

/** Everything the funnel shows, in one language; the plans are /pricing's (start-plans.ts), from the same rows and switches. */
export function planContent(locale: Locale, pricing: Parameters<typeof startPlans>[1], offer: boolean, now: Date): PlanContent {
  const copy = PLAN_FUNNEL_COPY[locale];
  const figure = (metric: { before: number; after: number }) => ({
    before: formatNumber(metric.before, locale),
    after: formatNumber(metric.after, locale),
    rise: `+${rise(metric.before, metric.after)}%`,
    // The grey bar's length against the orange one, which is full.
    share: Math.round((metric.before / metric.after) * 10000) / 100,
  });
  return {
    locale,
    copy,
    calendar: sampleCalendar(now, locale, { now: copy.calendar.now, tips: copy.calendar.tips }),
    weekdays: weekdayNames(locale),
    proof: {
      visits: figure(PLAN_CASE_STUDY.visits),
      impressions: figure(PLAN_CASE_STUDY.impressions),
      fine: format(copy.proof.fine, {
        days: PLAN_CASE_STUDY.days,
        date: formatDate(`${PLAN_CASE_STUDY.reported}T00:00:00Z`, locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
      }),
      // The success story is published in every language (lib/i18n/config.ts TRANSLATED_PATHS).
      href: localePath(locale, CASE_STUDY_PATH),
      photo: IMAGE_STUDIO.banner,
    },
    plans: startPlans(locale, pricing, offer),
    home: localePath(locale, "/"),
  };
}

/**
 * /plan and its screens (/plan/business, ...), English and translated: one
 * page whose browser part draws the screen the address names
 * (plan-flow.tsx). An address that names none goes to the first one, with
 * its campaign tags.
 */
export async function PlanPage({ locale, segments, searchParams }: { locale: Locale; segments: string[] | undefined; searchParams: Record<string, string | string[] | undefined> }) {
  if (stepFromSegments(segments) === null) {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(searchParams)) if (typeof value === "string") query.set(name, value);
    redirect(stepAddress(locale, 0, query));
  }
  // What /pricing and /start read, so the plans screen offers the same plans at the same prices.
  const plans = await listPlans();
  return <PlanFlow {...planContent(locale, plans, repgetOfferEnabled(), new Date())} />;
}
