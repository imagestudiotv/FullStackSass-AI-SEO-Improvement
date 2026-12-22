import { notFound } from "next/navigation";

import { isLocale } from "@/lib/i18n/config";

import { PlanPage, planMetadata } from "../../../plan/plan-page";

// Per request, like the English page.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/plan/[[...step]]">) {
  const { locale, step } = await params;
  return isLocale(locale) ? planMetadata(locale, step) : {};
}

/** The 30-day plan funnel in Spanish, French, Italian, German and Romanian. */
export default async function LocalizedPlanPage({ params, searchParams }: PageProps<"/[locale]/plan/[[...step]]">) {
  const { locale, step } = await params;
  // English lives at /plan.
  if (!isLocale(locale) || locale === "en") notFound();
  return <PlanPage locale={locale} segments={step} searchParams={await searchParams} />;
}
