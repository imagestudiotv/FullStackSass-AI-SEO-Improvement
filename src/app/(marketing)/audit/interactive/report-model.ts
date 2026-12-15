import {
  effortText,
  issueText,
  notAssessed as localisedNotAssessed,
  pathOf,
  rowDetail,
} from "@/app/(site)/(app)/websites/[websiteId]/health-model";
import { freeFindingIndexes } from "@/lib/audit/interactive/categories";
import type { AuditCategory, AuditViewer, InteractiveReport, ReportFinding } from "@/lib/audit/interactive/types";
import { fixFor } from "@/lib/audit/fixes";
import { ISSUE_LABELS, type AuditSummary, type Severity } from "@/lib/audit/rules";
import { localePath, type Locale } from "@/lib/i18n/config";
import { interactiveAuditCopy, type InteractiveAuditCopy } from "@/lib/i18n/dec12-s7";
import { format, formatDate, formatNumber, intlTag, plural, pluralForm } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";

import { signUpWithWebsite } from "../../_home/start-field";

/**
 * What one visitor may see of an interactive audit report, in their
 * language, built on the SERVER.
 *
 * THE LOCK IS HERE, NOT IN CSS. A finding the visitor has not unlocked is
 * reduced to its category and severity before anything is rendered, so its
 * name, text, pages and fix never reach the browser - a blur over real text
 * would leak it to anyone who opens the page source. The client component
 * (report-view.tsx) receives only this object.
 */

export type Band = "good" | "fair" | "poor";

export function bandOf(score: number): Band {
  return score >= 80 ? "good" : score >= 50 ? "fair" : "poor";
}

export type ViewFinding = {
  key: string;
  severity: Severity;
  label: string;
  detail: string | null;
  fix: string | null;
  effort: string | null;
  paths: string[];
  more: number;
  pageCount: number;
  fixHref: string;
};

/** A locked finding: only what the category card's counts already say. */
export type ViewLocked = { key: string; severity: Severity };

export type ViewCategory = {
  id: AuditCategory;
  name: string;
  about: string;
  score: number | null;
  band: Band | null;
  counts: Record<Severity, number>;
  /** The counts in words, pluralised in the reader's language ("2 Warnings", "2 Avisos"). */
  countLabels: Record<Severity, string>;
  findings: ViewFinding[];
  locked: ViewLocked[];
};

export type ViewSpeed =
  | { available: false }
  | { available: true; metrics: { label: string; value: string }[]; measured: string };

export type ReportView = {
  id: string;
  domain: string;
  siteName: string;
  previewImage: string | null;
  checked: string;
  pages: string;
  overall: number;
  band: Band;
  categories: ViewCategory[];
  lockedTotal: number;
  /** Everything visible (a paid plan). */
  unlocked: boolean;
  /** The branded print/PDF view is offered (a paid plan). */
  canPrint: boolean;
  viewer: AuditViewer["kind"];
  /** Where "Unlock" leads: sign-up with the website carried, or the plans. */
  unlockHref: string;
  /** The report's own path, the share link. */
  path: string;
  notAssessed: string | null;
  ai: { allowed: number; total: number; llms: boolean; schemaTypes: string[] };
  speed: ViewSpeed;
  checkAnotherHref: string;
};

/** The report's address in a language: /audit/report/<id>, /es/audit/report/<id>. */
export function reportBase(locale: Locale): string {
  return locale === "en" ? "/audit/report" : `/${locale}/audit/report`;
}

export function reportPath(locale: Locale, id: string): string {
  return `${reportBase(locale)}/${id}`;
}

/** Where "Fix it with RepGet" leads, for a finding of this category. */
export function fixHref(category: AuditCategory, viewer: AuditViewer, domain: string, locale: Locale): string {
  if (viewer.kind === "anonymous") {
    return signUpWithWebsite(localePath(locale, "/sign-up"), localePath(locale, "/onboarding/website"), domain);
  }
  if (!viewer.websiteId) return localePath(locale, "/website-improvements");
  const site = `/websites/${viewer.websiteId}`;
  if (category === "ai") return `${site}/ai-visibility`;
  if (category === "content") return `${site}/content`;
  if (category === "local") return localePath(locale, "/website-improvements");
  return site;
}

export function unlockHref(viewer: AuditViewer, domain: string, locale: Locale): string {
  if (viewer.kind === "anonymous") {
    return signUpWithWebsite(localePath(locale, "/sign-up"), localePath(locale, "/onboarding/website"), domain);
  }
  return viewer.websiteId ? `/billing?site=${encodeURIComponent(viewer.websiteId)}#plan` : "/billing#plan";
}

/** A decimal in the reader's convention, with a fixed number of digits: 0.9 s is "0,9 s" in German. */
export function formatDecimal(value: number, digits: number, locale: Locale): string {
  return new Intl.NumberFormat(intlTag(locale), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** The checks' params that hold a measured decimal (lib/audit/interactive/checks.ts). */
const DECIMAL_PARAMS = new Set(["seconds", "cls"]);

/**
 * The checks store their decimals as English text ("0.9", made with toFixed in
 * lib/audit/interactive/checks.ts): each is shown with the reader's separators,
 * keeping its digits. Words (names, lists) are left as they are.
 */
export function localiseParams(params: Record<string, string | number>, locale: Locale): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => {
      if (typeof value === "number") return [key, Number.isInteger(value) ? formatNumber(value, locale) : formatDecimal(value, 2, locale)];
      // Only the measured values: a business name such as "1.5 Bar" stays as it is written.
      const decimal = DECIMAL_PARAMS.has(key) ? /^-?\d+\.(\d+)$/.exec(value) : null;
      return [key, decimal ? formatDecimal(Number(value), decimal[1].length, locale) : value];
    }),
  );
}

/**
 * A count's words: "one|many" by the language's own plural rules (French says
 * "0 suggestion", English "0 suggestions"), Romanian's three forms by pluralForm.
 */
export function countLabel(template: string, count: number, locale: Locale): string {
  const forms = template.split("|");
  if (forms.length === 2) {
    const one = new Intl.PluralRules(intlTag(locale)).select(count) === "one";
    return format(forms[one ? 0 : 1], { count: formatNumber(count, locale) });
  }
  return format(pluralForm(template, count), { count: formatNumber(count, locale) });
}

/** One finding's words in the reader's language. */
function findingText(finding: ReportFinding, locale: Locale, copy: InteractiveAuditCopy) {
  const own = copy.findings[finding.type];
  if (own) {
    return { label: own.label, detail: format(own.detail, localiseParams(finding.params ?? {}, locale)), fix: own.fix, effort: null };
  }
  const health = getMessages(locale).app.health;
  const known = issueText(finding.type, health);
  const english = locale === "en";
  const classicFix = fixFor(finding.type);
  return {
    label: english ? (ISSUE_LABELS[finding.type] ?? known.label) : known.label,
    detail: english ? finding.detail : rowDetail(finding.type, finding.detail, health, locale),
    fix: english ? (classicFix?.fix ?? known.fix) : (known.fix ?? classicFix?.fix ?? null),
    effort: effortText(finding.type, health).effort,
  };
}

export function buildReportView({
  report,
  viewer,
  locale,
  freeLimit,
}: {
  report: InteractiveReport;
  viewer: AuditViewer;
  locale: Locale;
  freeLimit: number;
}): ReportView {
  const copy = interactiveAuditCopy(locale);
  const t = copy.report;
  const unlocked = viewer.kind === "paid";
  const free = unlocked ? null : freeFindingIndexes(report.findings, freeLimit);
  const homeLabel = t.homepage;

  let lockedTotal = 0;
  const categories: ViewCategory[] = report.categories.map((result) => {
    const findings: ViewFinding[] = [];
    const locked: ViewLocked[] = [];
    report.findings.forEach((finding, index) => {
      if (finding.category !== result.category) return;
      if (free && !free.has(index)) {
        // Position only: the key carries no type, so the markup says nothing the counts do not.
        locked.push({ key: `${result.category}-locked-${locked.length}`, severity: finding.severity });
        return;
      }
      const text = findingText(finding, locale, copy);
      findings.push({
        key: `${result.category}-${index}`,
        severity: finding.severity,
        label: text.label,
        detail: text.detail,
        fix: text.fix,
        effort: text.effort,
        paths: finding.scope === "site" ? [] : finding.urls.map((url) => pathOf(url, homeLabel)),
        more: finding.scope === "site" ? 0 : Math.max(0, finding.pageCount - finding.urls.length),
        pageCount: finding.scope === "site" ? 0 : finding.pageCount,
        fixHref: fixHref(finding.category, viewer, report.domain, locale),
      });
    });
    lockedTotal += locked.length;
    return {
      id: result.category,
      name: t.categories[result.category].name,
      about: t.categories[result.category].about,
      score: result.score,
      band: result.score === null ? null : bandOf(result.score),
      counts: result.counts,
      countLabels: {
        critical: countLabel(t.severityCount.critical, result.counts.critical, locale),
        warning: countLabel(t.severityCount.warning, result.counts.warning, locale),
        info: countLabel(t.severityCount.info, result.counts.info, locale),
      },
      findings,
      locked,
    };
  });

  const health = getMessages(locale).app.health;
  const skipped =
    report.notAssessed.length === 0
      ? null
      : locale === "en"
        ? report.notAssessed.join(", ").toLowerCase()
        : localisedNotAssessed({ pagesCrawled: report.pagesChecked, notAssessed: report.notAssessed } as unknown as AuditSummary, health).join(", ");

  const speed: ViewSpeed = report.speed.available
    ? {
        available: true,
        measured: format(t.speedMetrics.measured, { date: formatDate(report.speed.fetchedAt, locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) }),
        metrics: [
          { label: t.speedMetrics.performance, value: `${Math.round(report.speed.performance)}/100` },
          ...(report.speed.lcpMs !== null ? [{ label: t.speedMetrics.lcp, value: `${formatDecimal(report.speed.lcpMs / 1000, 1, locale)} s` }] : []),
          ...(report.speed.cls !== null ? [{ label: t.speedMetrics.cls, value: formatDecimal(report.speed.cls, 2, locale) }] : []),
          ...(report.speed.inpMs !== null
            ? [{ label: t.speedMetrics.inp, value: `${formatNumber(Math.round(report.speed.inpMs), locale)} ms` }]
            : report.speed.tbtMs !== null
              ? [{ label: t.speedMetrics.tbt, value: `${formatNumber(Math.round(report.speed.tbtMs), locale)} ms` }]
              : []),
        ],
      }
    : { available: false };

  return {
    id: report.id,
    domain: report.domain,
    siteName: report.siteName ?? report.domain,
    previewImage: report.previewImage,
    checked: format(t.checked, { date: formatDate(report.createdAt, locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) }),
    pages: plural(t.pages, report.pagesChecked),
    overall: report.overall,
    band: bandOf(report.overall),
    categories,
    lockedTotal,
    unlocked,
    canPrint: unlocked,
    viewer: viewer.kind,
    unlockHref: unlockHref(viewer, report.domain, locale),
    path: reportPath(locale, report.id),
    notAssessed: skipped,
    ai: {
      allowed: report.crawlers.filter((crawler) => crawler.allowed).length,
      total: report.crawlers.length,
      llms: report.llmsTxt,
      schemaTypes: report.schemaTypes.slice(0, 6),
    },
    speed,
    checkAnotherHref: localePath(locale, "/audit"),
  };
}
