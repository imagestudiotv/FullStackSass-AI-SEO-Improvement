import type { Metadata } from "next";

import { ExplorePage, exploreMetadata, type ExploreSearch } from "@/components/network/explore-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/explore - the Network's directory, which replaced /discover (docs/network.md). Per request. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = exploreMetadata(DEFAULT_LOCALE);

type Props = { searchParams: Promise<ExploreSearch> };

export default async function NetworkExplorePage({ searchParams }: Props) {
  return <ExplorePage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
