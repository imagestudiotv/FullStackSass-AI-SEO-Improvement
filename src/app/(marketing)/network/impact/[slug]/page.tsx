import { openImpactReport } from "@/components/impact/open-report";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/impact/<project> leads to the report's one address, /impact/<project>. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export default async function NetworkImpactReportPage({ params }: Props) {
  return openImpactReport(DEFAULT_LOCALE, (await params).slug);
}
