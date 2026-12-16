import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DiscoveryPage, type DiscoverySearch } from "@/components/network/discovery-page";
import { screenMetadata } from "@/components/network/screen-page";
import { isLocale } from "@/lib/i18n/config";

/** Business Discovery in another language: /it/network/discovery. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<DiscoverySearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? screenMetadata(locale, "discovery") : {};
}

export default async function LocalizedNetworkDiscoveryPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <DiscoveryPage locale={locale} search={await searchParams} />;
}
