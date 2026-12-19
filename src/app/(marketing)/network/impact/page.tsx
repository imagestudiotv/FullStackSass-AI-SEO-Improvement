import type { Metadata } from "next";

import { ImpactListPage, impactListMetadata, type ImpactListSearch } from "@/components/impact/list-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/impact - the public RepGet Impact reports (docs/impact.md). Per request. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return impactListMetadata(DEFAULT_LOCALE);
}

type Props = { searchParams: Promise<ImpactListSearch> };

export default async function NetworkImpactPage({ searchParams }: Props) {
  return <ImpactListPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
