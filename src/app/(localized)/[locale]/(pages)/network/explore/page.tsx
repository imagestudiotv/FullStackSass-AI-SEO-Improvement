import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExplorePage, exploreMetadata, type ExploreSearch } from "@/components/network/explore-page";
import { isLocale } from "@/lib/i18n/config";

/** The Network's directory in another language: /it/network/explore. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<ExploreSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? exploreMetadata(locale) : {};
}

export default async function LocalizedNetworkExplorePage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <ExplorePage locale={locale} search={await searchParams} />;
}
