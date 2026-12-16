import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { RankingsPage, type RankingsSearch } from "@/components/network/rankings-page";
import { screenMetadata } from "@/components/network/screen-page";
import { isLocale } from "@/lib/i18n/config";

/** Business Rankings in another language: /it/network/rankings. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<RankingsSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? screenMetadata(locale, "rankings") : {};
}

export default async function LocalizedNetworkRankingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <RankingsPage locale={locale} search={await searchParams} />;
}
