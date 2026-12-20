import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { portfolioMetadata, PortfolioPage, type PortfolioSearch } from "@/components/impact/portfolio-page";
import { isLocale } from "@/lib/i18n/config";

/** One business's public reports in another language: /it/impact/portfolio/<handle>. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; handle: string }>; searchParams: Promise<PortfolioSearch> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { locale, handle } = await params;
  return isLocale(locale) ? portfolioMetadata(locale, handle, await searchParams) : {};
}

export default async function LocalizedImpactPortfolio({ params, searchParams }: Props) {
  const { locale, handle } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <PortfolioPage locale={locale} handle={handle} search={await searchParams} />;
}
