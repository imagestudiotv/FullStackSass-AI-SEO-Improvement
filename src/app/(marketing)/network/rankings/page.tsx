import type { Metadata } from "next";

import { RankingsPage, type RankingsSearch } from "@/components/network/rankings-page";
import { screenMetadata } from "@/components/network/screen-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/rankings - Business Rankings (docs/network.md, "The redesign"). Per request. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return screenMetadata(DEFAULT_LOCALE, "rankings");
}

type Props = { searchParams: Promise<RankingsSearch> };

export default async function NetworkRankingsPage({ searchParams }: Props) {
  return <RankingsPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
