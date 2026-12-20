import { notFound } from "next/navigation";

import { openImpactReport } from "@/components/impact/open-report";
import { isLocale } from "@/lib/i18n/config";

/** /it/network/impact/<project> leads to the report's one address in that language, /it/impact/<project>. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; slug: string }> };

export default async function LocalizedNetworkImpactReportPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return openImpactReport(locale, slug);
}
