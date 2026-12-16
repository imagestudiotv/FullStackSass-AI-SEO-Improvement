import type { Metadata } from "next";

import { DiscoveryPage, type DiscoverySearch } from "@/components/network/discovery-page";
import { screenMetadata } from "@/components/network/screen-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/discovery - Business Discovery (docs/network.md, "The redesign"). Per request. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return screenMetadata(DEFAULT_LOCALE, "discovery");
}

type Props = { searchParams: Promise<DiscoverySearch> };

export default async function NetworkDiscoveryPage({ searchParams }: Props) {
  return <DiscoveryPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
