import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FeedPage, feedMetadata, type FeedSearch } from "@/components/network/feed-page";
import { isLocale } from "@/lib/i18n/config";

/** The Network's feed in another language: /it/network (docs/network.md). */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<FeedSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? feedMetadata(locale) : {};
}

export default async function LocalizedNetworkPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <FeedPage locale={locale} search={await searchParams} />;
}
