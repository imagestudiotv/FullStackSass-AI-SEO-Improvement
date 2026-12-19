import type { Metadata } from "next";

import { portfolioMetadata, PortfolioPage, type PortfolioSearch } from "@/components/impact/portfolio-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /impact/portfolio/<handle> - one business's public reports (docs/impact.md). */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<PortfolioSearch> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { handle } = await params;
  return portfolioMetadata(DEFAULT_LOCALE, handle, await searchParams);
}

export default async function ImpactPortfolio({ params, searchParams }: Props) {
  const { handle } = await params;
  return <PortfolioPage locale={DEFAULT_LOCALE} handle={handle} search={await searchParams} />;
}
