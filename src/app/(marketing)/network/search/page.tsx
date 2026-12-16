import type { Metadata } from "next";

import { SearchPage, type NetworkSearchParams } from "@/components/network/search-page";
import { screenMetadata } from "@/components/network/screen-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/search - Search Network (docs/network.md, "The redesign"). Per request. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return screenMetadata(DEFAULT_LOCALE, "search");
}

type Props = { searchParams: Promise<NetworkSearchParams> };

export default async function NetworkSearchPage({ searchParams }: Props) {
  return <SearchPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
