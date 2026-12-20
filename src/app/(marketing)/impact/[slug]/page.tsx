import type { Metadata } from "next";

import { ImpactReportPage, impactReportMetadata, type ReportSearch } from "@/components/impact/report-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /impact/<project> - a project's public report (docs/impact.md). Per request: its Network numbers are read live. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<ReportSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return impactReportMetadata(DEFAULT_LOCALE, (await params).slug);
}

export default async function ImpactPage({ params, searchParams }: Props) {
  return <ImpactReportPage locale={DEFAULT_LOCALE} slug={(await params).slug} search={await searchParams} />;
}
