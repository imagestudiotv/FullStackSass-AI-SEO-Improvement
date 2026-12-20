import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ImpactReportPage, impactReportMetadata, type ReportSearch } from "@/components/impact/report-page";
import { isLocale } from "@/lib/i18n/config";

/** A project's public report in another language: /it/impact/<project>. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; slug: string }>; searchParams: Promise<ReportSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  return isLocale(locale) ? impactReportMetadata(locale, slug) : {};
}

export default async function LocalizedImpactPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <ImpactReportPage locale={locale} slug={slug} search={await searchParams} />;
}
