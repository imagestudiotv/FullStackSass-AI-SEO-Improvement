import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ImpactListPage, impactListMetadata, type ImpactListSearch } from "@/components/impact/list-page";
import { isLocale } from "@/lib/i18n/config";

/** The public RepGet Impact reports in another language: /it/network/impact. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<ImpactListSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? impactListMetadata(locale) : {};
}

export default async function LocalizedNetworkImpactPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <ImpactListPage locale={locale} search={await searchParams} />;
}
