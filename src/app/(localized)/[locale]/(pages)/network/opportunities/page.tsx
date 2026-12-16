import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { OpportunitiesPage, type OpportunitiesSearch } from "@/components/network/opportunities-page";
import { screenMetadata } from "@/components/network/screen-page";
import { isLocale } from "@/lib/i18n/config";

/** Business Opportunities in another language: /it/network/opportunities. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<OpportunitiesSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? screenMetadata(locale, "opportunities") : {};
}

export default async function LocalizedNetworkOpportunitiesPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <OpportunitiesPage locale={locale} search={await searchParams} />;
}
