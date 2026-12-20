import type { Metadata } from "next";

import { portfolioMetadata, PortfolioPage } from "@/components/impact/portfolio-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /impact/sample/portfolio - the sample report's portfolio (docs/impact.md). The report itself is /impact/[slug]. */
export const dynamic = "force-dynamic";

export const generateMetadata = (): Promise<Metadata> => portfolioMetadata(DEFAULT_LOCALE, null);

export default function ImpactSamplePortfolio() {
  return <PortfolioPage locale={DEFAULT_LOCALE} handle={null} />;
}
