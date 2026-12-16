import {
  issueText,
  notAssessed as localisedNotAssessed,
  pathOf,
  rowDetail,
} from "@/app/(site)/(app)/websites/[websiteId]/health-model";
import { findingPenalty, freeFindingIndexes } from "@/lib/audit/interactive/categories";
import { bandOf, bucketOf, effortOf, PLAN_BUCKETS, scoreBase, type Band, type PlanBucket, type ScoreBase } from "@/lib/audit/interactive/plan";
import type { SpeedMeasurement } from "@/lib/audit/interactive/speed-source";
import type { AuditCategory, AuditViewer, HomePreview, InteractiveReport, ReportFinding } from "@/lib/audit/interactive/types";
import { fixFor } from "@/lib/audit/fixes";
import { ACCOUNT_AUDIT_MAX_PAGES } from "@/lib/audit/limits";
import { ISSUE_LABELS, type AuditSummary, type Severity } from "@/lib/audit/rules";
import { localePath, type Locale } from "@/lib/i18n/config";
import { interactiveAuditCopy, type InteractiveAuditCopy } from "@/lib/i18n/dec12-s7";
import { dec16AuditCopy, type AuditReportExtraCopy } from "@/lib/i18n/dec16-audit";
import { fixSteps } from "@/lib/i18n/dec16-audit-steps";
import { format, formatDate, formatNumber, intlTag, plural, pluralForm } from "@/lib/i18n/format";
import { getMessages } from "@/lib/i18n/messages";
import { FREE_PLAN } from "@/lib/plans/free-plan";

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
 *
 * Since 16 Dec two things about locked findings are told on purpose, and only
 * these: how many wait in each part of the plan (lockedPlan), and up to
 * TEASERS counted facts ("14 pictures without a description") - a number from
 * the report and the kind of problem, never its pages, its text or its fix.
 */

export type ViewFinding = {
  /** The check's type: one finding per type, so a finding set aside is recognised on the site's next report. */
  key: string;
  category: AuditCategory;
  severity: Severity;
  /** When to do it (the fix-first plan). */
  bucket: PlanBucket;
  /** The points it takes off its area, for the estimated score. */
  cost: number;
  steps: string[];
  /** How to see that the fix worked. */
  check: string | null;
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

/** One device's test, its figures in the order of `rows`. */
export type ViewSpeedColumn = { device: "phone" | "computer"; score: number; band: Band; values: (string | null)[] };

export type ViewSpeed = { available: false } | { available: true; rows: string[]; columns: ViewSpeedColumn[]; measured: string };

/** A counted fact about the site whose finding is still locked. */
export type ViewTeaser = { count: string; label: string; severity: Severity };

/** What the unlock dialog says and where it leads, for this viewer. */
export type ViewUnlock = {
  body: string;
  /** Whether this reader can still start the free trial. */
  canTry: boolean;
  /** What a free account gives: for visitors only, a free account already has it. */
  account: { points: string[]; href: string } | null;
  trial: { points: string[]; href: string };
};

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
  viewer: AuditViewer["kind"];
  /** Null when nothing is locked. */
  unlock: ViewUnlock | null;
  /** How many locked findings wait in each part of the plan. */
  lockedPlan: Record<PlanBucket, number>;
  teasers: ViewTeaser[];
  /** The report's scoring, to work out the estimate; null when it cannot be trusted (plan.ts). */
  scoreBase: ScoreBase[] | null;
  /** The homepage as Google and a shared link show it; null on a report stored before 16 Dec. */
  home: HomePreview | null;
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

/**
 * Where "Unlock" leads: for a visitor, sign-up with the website carried to
 * setup, which ends at the plans. For a free account, Billing for its website;
 * with no website yet there is nothing to buy a plan for, so it adds this one
 * first (next=1: the form opens whatever the account was invited to) and
 * setup ends at the plans too.
 */
export function unlockHref(viewer: AuditViewer, domain: string, locale: Locale): string {
  if (viewer.kind === "anonymous") {
    return signUpWithWebsite(localePath(locale, "/sign-up"), localePath(locale, "/onboarding/website"), domain);
  }
  if (viewer.kind === "free" && viewer.hasWebsite === false) return `/onboarding/website?next=1&domain=${encodeURIComponent(domain)}`;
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
  const effort = dec16AuditCopy(locale).report.effort[effortOf(finding.type)];
  const own = copy.findings[finding.type];
  if (own) {
    return { label: own.label, detail: format(own.detail, localiseParams(finding.params ?? {}, locale)), fix: own.fix, effort };
  }
  const health = getMessages(locale).app.health;
  const known = issueText(finding.type, health);
  const english = locale === "en";
  const classicFix = fixFor(finding.type);
  return {
    label: english ? (ISSUE_LABELS[finding.type] ?? known.label) : known.label,
    detail: english ? finding.detail : rowDetail(finding.type, finding.detail, health, locale),
    fix: english ? (classicFix?.fix ?? known.fix) : (known.fix ?? classicFix?.fix ?? null),
    effort,
  };
}

/** Counted facts shown for locked findings, at most. */
export const TEASERS = 3;

/** The number a finding counted on the site, or null when it states no number. */
export function countedNumber(finding: ReportFinding): number | null {
  if (finding.type === "ai_crawlers_blocked") return typeof finding.params?.count === "number" ? finding.params.count : null;
  if (finding.type === "images_missing_alt") {
    if (typeof finding.total === "number") return finding.total;
    // A report stored before 16 Dec: the first page's own count, true for the site only when it is the only page.
    const first = finding.pageCount === 1 ? /^(\d+) of \d+ images/.exec(finding.detail) : null;
    return first ? Number(first[1]) : null;
  }
  return finding.scope === "page" ? finding.pageCount : null;
}

/** The locked findings' biggest numbers; of equal ones, the report's own order (most important first). */
function teasersOf(locked: ReportFinding[], locale: Locale, x: AuditReportExtraCopy): ViewTeaser[] {
  return locked
    .map((finding) => ({ template: x.counted[finding.type], number: countedNumber(finding) ?? 0, severity: finding.severity }))
    .filter(({ template, number }) => Boolean(template) && number > 0)
    .sort((a, b) => b.number - a.number)
    .slice(0, TEASERS)
    .map(({ template, number, severity }) => ({ count: formatNumber(number, locale), label: pluralForm(template, number).replace("{count}", "").trim(), severity }));
}

/** One device's figures, in the order of the rows' labels. */
function speedColumn(speed: SpeedMeasurement, device: ViewSpeedColumn["device"], locale: Locale, reply: "inp" | "tbt"): ViewSpeedColumn {
  const response = reply === "inp" ? speed.inpMs : speed.tbtMs;
  const score = Math.round(speed.performance);
  return {
    device,
    score,
    band: bandOf(score),
    values: [
      speed.lcpMs !== null ? `${formatDecimal(speed.lcpMs / 1000, 1, locale)} s` : null,
      speed.cls !== null ? formatDecimal(speed.cls, 2, locale) : null,
      response !== null ? `${formatNumber(Math.round(response), locale)} ms` : null,
    ],
  };
}

export function buildReportView({
  report,
  viewer,
  locale,
  freeLimit,
  trialDays = 0,
}: {
  report: InteractiveReport;
  viewer: AuditViewer;
  locale: Locale;
  freeLimit: number;
  trialDays?: number;
}): ReportView {
  const copy = interactiveAuditCopy(locale);
  const t = copy.report;
  const x = dec16AuditCopy(locale).report;
  const unlocked = viewer.kind === "paid";
  const free = unlocked ? null : freeFindingIndexes(report.findings, freeLimit);
  const homeLabel = t.homepage;

  const lockedPlan = Object.fromEntries(PLAN_BUCKETS.map((bucket) => [bucket, 0])) as Record<PlanBucket, number>;
  const lockedFindings = free ? report.findings.filter((_, index) => !free.has(index)) : [];
  for (const finding of lockedFindings) lockedPlan[bucketOf(finding.severity, effortOf(finding.type))] += 1;
  const teasers = teasersOf(lockedFindings, locale, x);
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
      const how = fixSteps(finding.type, locale);
      findings.push({
        key: finding.type,
        category: finding.category,
        severity: finding.severity,
        bucket: bucketOf(finding.severity, effortOf(finding.type)),
        cost: findingPenalty(finding, report.pagesChecked),
        steps: how?.steps ?? [],
        check: how?.check ?? null,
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
        measured: format(x.speed.measured, { date: formatDate(report.speed.fetchedAt, locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) }),
        rows: [t.speedMetrics.lcp, t.speedMetrics.cls, report.speed.inpMs !== null ? t.speedMetrics.inp : t.speedMetrics.tbt],
        columns: [
          speedColumn(report.speed, "phone", locale, report.speed.inpMs !== null ? "inp" : "tbt"),
          ...(report.speedDesktop?.available ? [speedColumn(report.speedDesktop, "computer", locale, report.speed.inpMs !== null ? "inp" : "tbt")] : []),
        ],
      }
    : { available: false };

  const href = unlockHref(viewer, report.domain, locale);
  const canTry = trialDays > 0 && !(viewer.kind === "free" && viewer.trialUsed);
  const unlock: ViewUnlock | null =
    lockedTotal === 0
      ? null
      : {
          body: plural(viewer.kind === "anonymous" ? x.dialog.anonBody : canTry ? x.dialog.freeBody : x.dialog.usedBody, lockedTotal, { domain: report.domain }),
          canTry,
          account: viewer.kind === "anonymous" ? { points: x.dialog.accountPoints.map((point) => format(point, { freePages: FREE_PLAN.auditPages })), href } : null,
          trial: {
            points: x.dialog.trialPoints
              .slice(0, canTry ? 3 : 2)
              .map((point) => format(point, { pages: ACCOUNT_AUDIT_MAX_PAGES, days: plural(x.dialog.days, trialDays) })),
            href,
          },
        };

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
    viewer: viewer.kind,
    unlock,
    lockedPlan,
    teasers,
    scoreBase: scoreBase(report),
    home: report.home ?? null,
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
