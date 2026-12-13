import { ReportPageContent, reportMetadata } from "../../interactive/report-page";

// One stored report, seen by one viewer (their plan decides what is unlocked): never prerendered.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/audit/report/[id]">) {
  const { id } = await params;
  return reportMetadata("en", id);
}

/** An interactive audit report, in English (interactive/report-page.tsx); other languages: [locale]/audit/report/[id]. */
export default async function AuditReportPage({ params }: PageProps<"/audit/report/[id]">) {
  const { id } = await params;
  return <ReportPageContent locale="en" id={id} />;
}
