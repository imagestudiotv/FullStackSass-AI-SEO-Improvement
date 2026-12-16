import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SearchPage, type NetworkSearchParams } from "@/components/network/search-page";
import { screenMetadata } from "@/components/network/screen-page";
import { isLocale } from "@/lib/i18n/config";

/** Search Network in another language: /it/network/search. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<NetworkSearchParams> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? screenMetadata(locale, "search") : {};
}

export default async function LocalizedNetworkSearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <SearchPage locale={locale} search={await searchParams} />;
}
