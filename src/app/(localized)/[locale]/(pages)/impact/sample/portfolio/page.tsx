import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { portfolioMetadata, PortfolioPage } from "@/components/impact/portfolio-page";
import { isLocale } from "@/lib/i18n/config";

/** The sample report's portfolio in another language: /it/impact/sample/portfolio. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? portfolioMetadata(locale, null) : {};
}

export default async function LocalizedImpactSamplePortfolio({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <PortfolioPage locale={locale} handle={null} />;
}
