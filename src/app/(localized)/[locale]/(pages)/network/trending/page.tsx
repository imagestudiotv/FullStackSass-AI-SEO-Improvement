import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { TrendingPage, trendingMetadata, type TrendingSearch } from "@/components/network/trending-page";
import { isLocale } from "@/lib/i18n/config";

/** The Network's trending page in another language: /it/network/trending. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<TrendingSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? trendingMetadata(locale) : {};
}

export default async function LocalizedNetworkTrendingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <TrendingPage locale={locale} search={await searchParams} />;
}
