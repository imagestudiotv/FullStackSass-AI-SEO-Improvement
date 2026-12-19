import "server-only";

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { postPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { REPORT_SECTIONS, type ReportSection } from "@/lib/impact/config";
import { impactPath } from "@/lib/impact/links";
import { publicReport, type PublicReport } from "@/lib/impact/report";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { SHARE_IMAGE } from "@/lib/share-image";

import { ImpactReport } from "./report";

/**
 * /impact/<project> in every language (docs/impact.md). A private, unknown
 * or taken-down project, and every project while RepGet Impact is switched
 * off, is the same 404, and its name is not in the page's head either.
 */

export type ReportSearch = { section?: string | string[] };

const NOT_FOUND: Metadata = { title: { absolute: "RepGet" }, robots: { index: false, follow: false } };

export async function impactReportMetadata(locale: Locale, slug: string): Promise<Metadata> {
  const { open, preview } = await impactAccess();
  const report = open ? await publicReport(slug) : null;
  if (!report) return NOT_FOUND;
  const copy = IMPACT_COPY[locale].meta;
  const name = [report.name, report.subtitle].filter(Boolean).join(" ");
  return {
    title: { absolute: format(copy.title, { name }) },
    description: format(copy.description, { by: report.preparedBy }),
    // One report, one address: the other languages point at the English one, as a Network post does.
    ...publicPageMetadata(impactPath("en", report.slug), { locale: "en", openGraph: { siteName: "RepGet", type: "website", images: [report.coverUrl ? { url: report.coverUrl, alt: name } : SHARE_IMAGE] } }),
    // Made-up numbers do not belong in search results.
    ...(report.sample || preview ? { robots: { index: false, follow: true } } : {}),
  };
}

/** Network posts open in the reader's language. */
function inLanguage(report: PublicReport, locale: Locale): PublicReport {
  if (locale === "en") return report;
  const rows = report.rows.map((row) => {
    const post = row.channel === "network" && row.url?.startsWith("/post/") ? row.url.slice("/post/".length) : null;
    return post ? { ...row, url: postPath(locale, post) } : row;
  });
  return { ...report, rows };
}

export async function ImpactReportPage({ locale, slug, search }: { locale: Locale; slug: string; search: ReportSearch }) {
  const { preview } = await requireImpact();
  const report = await publicReport(slug);
  if (!report) notFound();
  const start = REPORT_SECTIONS.find((section) => section === search.section) ?? ("overview" satisfies ReportSection);
  // A fresh start when the address changes to another section or project.
  return <ImpactReport key={`${report.slug}:${start}`} report={inLanguage(report, locale)} copy={IMPACT_COPY[locale]} locale={locale} start={start} preview={preview} />;
}
