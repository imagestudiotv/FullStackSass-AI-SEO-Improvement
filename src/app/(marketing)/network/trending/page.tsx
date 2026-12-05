import type { Metadata } from "next";

import { TrendingPage, trendingMetadata, type TrendingSearch } from "@/components/network/trending-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/trending - the Network's topics and its most upvoted discussions (design trendingPage). Per request. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = trendingMetadata(DEFAULT_LOCALE);

type Props = { searchParams: Promise<TrendingSearch> };

export default async function NetworkTrendingPage({ searchParams }: Props) {
  return <TrendingPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
