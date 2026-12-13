import { notFound } from "next/navigation";

import { isLocale } from "@/lib/i18n/config";

import { ReportPageContent, reportMetadata } from "@/app/(marketing)/audit/interactive/report-page";

// Per request, like the English page: the viewer's plan decides what is unlocked.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/audit/report/[id]">) {
  const { locale, id } = await params;
  return isLocale(locale) ? reportMetadata(locale, id) : {};
}

/** An interactive audit report in Spanish, French, Italian, German or Romanian. */
export default async function LocalisedAuditReportPage({ params }: PageProps<"/[locale]/audit/report/[id]">) {
  const { locale, id } = await params;
  // English lives at /audit/report/<id>.
  if (!isLocale(locale) || locale === "en") notFound();
  return <ReportPageContent locale={locale} id={id} />;
}
