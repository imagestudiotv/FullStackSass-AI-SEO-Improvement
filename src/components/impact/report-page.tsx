import "server-only";

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { postPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { FEEDBACK_COPY } from "@/lib/feedback/copy";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { SUGGEST_COPY } from "@/lib/i18n/impact-suggest";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { REPORT_SECTIONS, type ReportSection } from "@/lib/impact/config";
import { impactPath } from "@/lib/impact/links";
import { portfolioPath, SAMPLE_SLUG, samplePortfolioPath } from "@/lib/impact/page-links";
import { portfolioHandleOf, reportForPage } from "@/lib/impact/public-pages";
import type { PublicReport } from "@/lib/impact/report";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { absolute, ImpactBar, NOT_FOUND_METADATA, SHARE_PICTURE, StructuredData, type BarReport } from "./page-parts";
import { ImpactReport } from "./report";

/**
 * /impact/<project> in every language (docs/impact.md), and /impact/sample,
 * the built-in example. A private, unknown or taken-down project, and every
 * project while RepGet Impact is switched off, is the same 404, and its name
 * is not in the page's head either.
 */

export type ReportSearch = { section?: string | string[] };

export async function impactReportMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { open, preview } = await impactAccess();
  const report = open ? await reportForPage(slug) : null;
  if (!report) return NOT_FOUND_METADATA;
  const copy = IMPACT_COPY[locale].meta;
  const name = [report.name, report.subtitle].filter(Boolean).join(" ");
  return {
    title: { absolute: format(copy.title, { name }) },
    description: format(copy.description, { by: report.preparedBy }),
    // One report, one address: the other languages point at the English one, as a Network post does.
    ...publicPageMetadata(impactPath("en", report.slug), { locale: "en", openGraph: { siteName: "RepGet", type: "website", images: [report.coverUrl ? { url: report.coverUrl, alt: name } : SHARE_PICTURE] } }),
    // Made-up numbers and an owner's private preview do not belong in search results.
    ...(report.sample || report.ownerOnly || preview ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Network posts open in the reader's language. */
export function inLanguage(report: PublicReport, locale: Locale): PublicReport {
  if (locale === "en") return report;
  const rows = report.rows.map((row) => {
    const post = row.channel === "network" && row.url?.startsWith("/post/") ? row.url.slice("/post/".length) : null;
    return post ? { ...row, url: postPath(locale, post) } : row;
  });
  return { ...report, rows };
}

/** What the bar of pages needs to know of a report. */
export async function barOf(report: PublicReport, locale: Locale): Promise<BarReport> {
  const handle = report.slug === SAMPLE_SLUG ? null : await portfolioHandleOf(report.slug);
  return { slug: report.slug, reference: report.reference, topic: report.topic, portfolio: report.slug === SAMPLE_SLUG ? samplePortfolioPath(locale) : handle && portfolioPath(locale, handle) };
}

export async function ImpactReportPage({ locale, slug, search }: { locale: Locale; slug: string; search: ReportSearch }) {
  const { preview } = await requireImpact();
  const report = await reportForPage(slug);
  if (!report) notFound();
  const start = REPORT_SECTIONS.find((section) => section === search.section) ?? ("overview" satisfies ReportSection);
  const { bar, print, pdfNote } = IMPACT_PAGES_COPY[locale];
  return (
    <>
      {report.sample || report.ownerOnly || preview ? null : (
        <StructuredData
          data={{
            "@context": "https://schema.org",
            "@type": "Report",
            name: [report.name, report.subtitle].filter(Boolean).join(" "),
            reportNumber: report.reference,
            url: absolute(impactPath("en", report.slug)),
            creditText: report.preparedBy,
            dateModified: report.date,
            isAccessibleForFree: true,
          }}
        />
      )}
      <ImpactBar locale={locale} here="report" report={await barOf(report, locale)} />
      {/* A fresh start when the address changes to another section or project. */}
      <ImpactReport key={`${report.slug}:${start}`} report={inLanguage(report, locale)} copy={IMPACT_COPY[locale]} words={{ bar, print, pdfNote }} locale={locale} start={start} preview={preview} asks={{ words: SUGGEST_COPY[locale].report, feedback: FEEDBACK_COPY[locale] }} />
    </>
  );
}
