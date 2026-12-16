import type { Metadata } from "next";

import { OpportunitiesPage, type OpportunitiesSearch } from "@/components/network/opportunities-page";
import { screenMetadata } from "@/components/network/screen-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/opportunities - Business Opportunities (docs/network.md, "The redesign"). Per request. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return screenMetadata(DEFAULT_LOCALE, "opportunities");
}

type Props = { searchParams: Promise<OpportunitiesSearch> };

export default async function NetworkOpportunitiesPage({ searchParams }: Props) {
  return <OpportunitiesPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
