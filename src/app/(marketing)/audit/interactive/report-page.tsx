import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PUBLIC_ISSUE_LIMIT } from "@/lib/audit/public-audit";
import { loadReport } from "@/lib/audit/interactive/report-store";
import { resolveAuditViewer } from "@/lib/audit/interactive/viewer";
import type { AuditViewer, InteractiveReport } from "@/lib/audit/interactive/types";
import { startingOffer } from "@/lib/billing";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { interactiveAuditCopy } from "@/lib/i18n/dec12-s7";
import { format } from "@/lib/i18n/format";
import { SITE_OPEN_GRAPH } from "@/lib/seo/page-metadata";

import { AuditEnding } from "../audit-ending";
import { buildReportView, reportPath } from "./report-model";
import { InteractiveReportView } from "./report-view";

/**
 * An interactive audit report's own page, /audit/report/<id> and
 * /<locale>/audit/report/<id> (Dec 12 ticket). Its address is the share
 * link: anyone with it sees the same free/locked view a visitor would, a
 * signed-in account sees its own (a paid plan: everything, and the PDF).
 *
 * Never indexed (noindex, nofollow): a report is about one business and is
 * found only through its link. Shown whatever the "Interactive audit" switch
 * says, so a link already shared keeps working; the switch decides whether
 * new reports are made.
 */

/**
 * The same report in every language (hreflang), English as x-default: each
 * language's page exists for every report (/es/audit/report/<id>...), and the
 * footer's language switch offers the same set (components/language-switcher.tsx).
 */
export function reportAlternates(id: string): Record<Locale | "x-default", string> {
  const byLocale = Object.fromEntries(LOCALES.map((locale) => [locale, reportPath(locale, id)])) as Record<Locale, string>;
  return { ...byLocale, "x-default": reportPath("en", id) };
}

export async function reportMetadata(locale: Locale, id: string): Promise<Metadata> {
  const report = await loadReport(id).catch(() => null);
  const robots = { index: false, follow: false, googleBot: { index: false, follow: false } };
  if (!report) return { robots };
  const t = interactiveAuditCopy(locale).report;
  const values = { domain: report.domain, score: report.overall };
  const title = format(t.metaTitle, values);
  const description = format(t.metaDescription, values);
  const path = reportPath(locale, report.id);
  const image = { url: `/api/audit/report/${report.id}/og`, width: 1200, height: 630, alt: format(t.shareSummary, values) };
  return {
    title,
    description,
    robots,
    alternates: { canonical: path, languages: reportAlternates(report.id) },
    openGraph: { ...SITE_OPEN_GRAPH, url: path, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

/** The page's body for a report and a viewer: separated from the loading so render tests need no database. */
export function ReportBody({
  report,
  viewer,
  locale,
  offer,
}: {
  report: InteractiveReport;
  viewer: AuditViewer;
  locale: Locale;
  offer: { price: string | null; trialDays: number };
}) {
  const copy = interactiveAuditCopy(locale);
  const view = buildReportView({ report, viewer, locale, freeLimit: PUBLIC_ISSUE_LIMIT });
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
      <h1 className="sr-only">{format(copy.report.metaTitle, { domain: report.domain, score: report.overall })}</h1>
      <InteractiveReportView view={view} t={copy.report} />
      {/* The classic report's ending, for anyone not on a paid plan: the same offer, the real locked count. */}
      {viewer.kind !== "paid" ? (
        <div className="mt-10 print:hidden">
          <AuditEnding domain={report.domain} hiddenIssues={view.lockedTotal} offer={offer} locale={locale} />
        </div>
      ) : null}
    </div>
  );
}

export async function ReportPageContent({ locale, id }: { locale: Locale; id: string }) {
  const report = await loadReport(id).catch(() => null);
  if (!report) notFound();
  const [viewer, offer] = await Promise.all([resolveAuditViewer(report.domain), startingOffer().catch(() => ({ price: null, trialDays: 0 }))]);
  return <ReportBody report={report} viewer={viewer} locale={locale} offer={offer} />;
}
