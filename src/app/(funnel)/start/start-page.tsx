import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CASE_STUDY_STORY_COPY } from "@/lib/i18n/dec17-case-study";
import { START_FUNNEL_COPY } from "@/lib/i18n/dec18-website";
import { localePath, type Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber, intlTag } from "@/lib/i18n/format";
import { finalCtaCopy } from "@/lib/i18n/home/final-cta";
import { heroCopy } from "@/lib/i18n/home/hero";
import { CASE_STUDY_PATH, caseStudyReport, IMAGE_STUDIO, type CaseStudyReportNumbers } from "@/lib/marketing/case-study-image-studio";
import { listPlans } from "@/lib/billing";
import type { PlanRow } from "@/lib/billing-shared";
import { repgetOfferEnabled } from "@/lib/billing/repget-offer";
import type { FreePlanCounter } from "@/lib/plans/free-plan";
import { freeFlowEnabled } from "@/lib/plans/free-flow-server";
import { getFreePlanCounter } from "@/lib/plans/free-plan-server";
import { stepAddress, stepFromSegments } from "@/lib/start-funnel/state";
import { readImageStudioReport } from "@/lib/success-stories/image-studio-read";

import { StartFlow, type StartContent, type StartFigure } from "./start-flow";
import { startPlans } from "./start-plans";

/** For ads only: never indexed, in no menu and not in the sitemap (its path is private in lib/i18n/config.ts). */
export function startMetadata(locale: Locale): Metadata {
  const t = START_FUNNEL_COPY[locale];
  return { title: t.metaTitle, description: t.metaDescription, robots: { index: false, follow: false } };
}

/**
 * Everything the funnel shows, in one language. The case study's figures are
 * the published report's (Admin -> Success stories -> Image Studio), worked
 * out as on its own page; the plans are /pricing's (start-plans.ts), from
 * the same rows and switches.
 */
export function startContent(
  locale: Locale,
  report: CaseStudyReportNumbers,
  pricing: { plans: PlanRow[]; offer: boolean; freeCounter: FreePlanCounter | null; freeFlow: boolean },
): StartContent {
  const copy = START_FUNNEL_COPY[locale];
  const hero = heroCopy(locale).hero;
  const study = CASE_STUDY_STORY_COPY[locale].story;
  const numbers = caseStudyReport(report);
  const figure = (key: "clicks" | "impressions"): StartFigure => {
    const metric = numbers[key];
    return {
      before: formatNumber(metric.baseline, locale),
      after: formatNumber(metric.latest, locale),
      beforeShare: metric.share,
      afterShare: metric.latestShare,
      growth: metric.grew ? metric.increase.toLocaleString(intlTag(locale), { style: "percent", maximumFractionDigits: 0, signDisplay: "always" }) : null,
    };
  };
  return {
    locale,
    copy,
    field: {
      label: hero.websiteLabel,
      placeholder: hero.websitePlaceholder,
      empty: finalCtaCopy(locale).form.emptyWebsite,
      invalid: hero.invalidWebsite,
      social: hero.socialWebsite,
    },
    result: {
      clicks: figure("clicks"),
      impressions: figure("impressions"),
      source: format(copy.result.source, { days: report.days, date: formatDate(`${report.published}T00:00:00Z`, locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) }),
      ownership: study.ownershipText,
      banner: { src: IMAGE_STUDIO.banner.src, alt: study.bannerAlt },
      href: localePath(locale, CASE_STUDY_PATH),
    },
    plans: startPlans(locale, pricing.plans, pricing.offer, pricing.freeCounter, pricing.freeFlow),
  };
}

/**
 * /start and its screens (/start/goal, ...), English and translated: one
 * page, whose browser part draws the screen the address names
 * (start-flow.tsx). An address that names none goes to the first one, with
 * its campaign tags.
 */
export async function StartPage({ locale, segments, searchParams }: { locale: Locale; segments: string[] | undefined; searchParams: Record<string, string | string[] | undefined> }) {
  if (!stepFromSegments(segments)) {
    const query = new URLSearchParams();
    for (const [name, value] of Object.entries(searchParams)) if (typeof value === "string") query.set(name, value);
    redirect(stepAddress(locale, "site", query));
  }
  // What /pricing reads (pricing/page.tsx), so the last screen offers the same plans at the same prices.
  const [report, plans, freeCounter, freeFlow] = await Promise.all([
    readImageStudioReport(),
    listPlans(),
    // Optional: a failed read only leaves out the check whether Free is full; onboarding makes it again.
    getFreePlanCounter().catch(() => null),
    freeFlowEnabled(),
  ]);
  return <StartFlow {...startContent(locale, report, { plans, offer: repgetOfferEnabled(), freeCounter, freeFlow })} />;
}
