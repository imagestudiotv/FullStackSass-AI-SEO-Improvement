import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { listPlans } from "@/lib/billing";
import { repgetOfferEnabled } from "@/lib/billing/repget-offer";
import { localePath, type Locale } from "@/lib/i18n/config";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { PLAN_FUNNEL_COPY } from "@/lib/i18n/dec22-plan-funnel";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { CASE_STUDY_PATH, IMAGE_STUDIO } from "@/lib/marketing/case-study-image-studio";

import { startPlans } from "../start/start-plans";
import { PlanFlow, type PlanContent } from "./plan-flow";
import { PLAN_PATH, sampleCalendar, stepAddress, stepFromSegments, weekdayNames } from "./plan-logic";

/**
 * Public since 23 Dec 2026 (Daniel: "make this link visible to Google"): the
 * first screen, /plan and /<language>/plan, is indexed, with its canonical
 * and hreflang (lib/i18n/config.ts TRANSLATED_PATHS) and in the sitemap. The
 * later screens (/plan/goal, ...) are one visitor's answers: noindex, their
 * canonical the first screen.
 */
export function planMetadata(locale: Locale, segments?: string[]): Metadata {
  const t = PLAN_FUNNEL_COPY[locale];
  const page = { title: { absolute: t.metaTitle }, description: t.metaDescription, ...publicPageMetadata(PLAN_PATH, { locale }) };
  return segments?.length ? { ...page, robots: { index: false, follow: true } } : page;
}

/** The rise from before to after, in whole per cent. */
const rise = (before: number, after: number) => Math.round(((after - before) / before) * 100);

/**
 * Image Studio's figures (Google Search Console, 28 days). The "before"
 * ones (283 clicks, 18,059 impressions) are the design's; Daniel confirmed
 * them on 22 Dec 2026 and gave the "after" ones of that day: "The clicks
 * are 700 now and impressions are 70.000". The published case study
 * (lib/marketing/case-study-image-studio.ts) keeps its own report of
 * 2 December (665 clicks, 56,800 impressions). Change them here, once.
 */
export const PLAN_CASE_STUDY = {
  days: 28,
  reported: "2026-12-22",
  visits: { before: 283, after: 700, rise: rise(283, 700) },
  impressions: { before: 18059, after: 70000, rise: rise(18059, 70000) },
} as const;

/** Everything the funnel shows, in one language; the plans are /pricing's (start-plans.ts), from the same rows and switches. */
export function planContent(locale: Locale, pricing: Parameters<typeof startPlans>[1], offer: boolean, now: Date): PlanContent {
  const copy = PLAN_FUNNEL_COPY[locale];
  const figure = (metric: { before: number; after: number; rise: number }) => ({
    before: formatNumber(metric.before, locale),
    after: formatNumber(metric.after, locale),
    rise: `+${metric.rise}%`,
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
