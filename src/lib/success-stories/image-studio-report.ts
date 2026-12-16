import { DEFAULT_REPORT, IMAGE_STUDIO, type CaseStudyReportNumbers } from "@/lib/marketing/case-study-image-studio";

import type { CaseStudyCopyChanges } from "./image-studio-copy";
import { CaseStudyError, isIsoDay } from "./image-studio-fields";

/**
 * The latest search report on the Image Studio case study, edited in Admin ->
 * Success stories -> Image Studio -> Search report: the Search Console
 * numbers, the report's date and length, and the audit score. Everything
 * worked out from them follows (caseStudyReport). Nothing saved shows the
 * numbers written in code (DEFAULT_REPORT).
 *
 * Kept in case_studies.copy beside the page text, under its own key: readCopy
 * reads the languages only, so each part ignores the other, and each save
 * keeps the other (lib/admin/image-studio-story.ts). No server imports: the
 * admin form uses this too.
 */

/** What case_studies.copy holds: the page text by language, and the report. */
export type StoredCaseStudyCopy = CaseStudyCopyChanges & { report?: CaseStudyReportNumbers };

/** As the form sends it: every number as typed. */
export type CaseStudyReportInput = Record<keyof CaseStudyReportNumbers, string>;

/**
 * days: three weeks to about three months, the lengths that can fairly be set
 * against the eight weeks before RepGet (Search Console's presets are 28 days
 * and 3 months).
 */
export const REPORT_LIMITS = {
  days: { min: 20, max: 100 },
  clicks: 100_000_000,
  impressions: 1_000_000_000,
  position: { min: 1, max: 100 },
  score: 100,
} as const;

const WHOLE = /^\d{1,10}$/;
const ONE_DECIMAL = /^\d{1,3}(\.\d)?$/;

function number(raw: unknown, what: string, pattern: RegExp, min: number, max: number): number {
  const typed = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw.trim() : "";
  if (!typed) throw new CaseStudyError(`${what}: type the number`);
  if (!pattern.test(typed)) {
    throw new CaseStudyError(pattern === WHOLE ? `${what}: a whole number, digits only` : `${what}: a number with at most one decimal, such as 14.4`);
  }
  const value = Number(typed);
  if (value < min || value > max) throw new CaseStudyError(`${what}: a number from ${min.toLocaleString("en")} to ${max.toLocaleString("en")}`);
  return value;
}

/** Checks the report's numbers. Throws CaseStudyError with a message for the form. */
export function cleanReport(input: unknown, now = new Date()): CaseStudyReportNumbers {
  if (!input || typeof input !== "object") throw new CaseStudyError("The form could not be read. Reload the page and try again.");
  const raw = input as Record<string, unknown>;
  const published = raw.published;
  if (!isIsoDay(published)) throw new CaseStudyError("Report date: choose a date");
  if (published < IMAGE_STUDIO.started) throw new CaseStudyError("Report date: RepGet started on Image Studio on 1 October 2026 - choose that day or a later one");
  // A day's grace: it can already be tomorrow where the owner is.
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (published > tomorrow) throw new CaseStudyError("Report date: choose today or an earlier day");
  const report: CaseStudyReportNumbers = {
    published,
    days: number(raw.days, "Days", WHOLE, REPORT_LIMITS.days.min, REPORT_LIMITS.days.max),
    clicks: number(raw.clicks, "Clicks", WHOLE, 1, REPORT_LIMITS.clicks),
    impressions: number(raw.impressions, "Impressions", WHOLE, 1, REPORT_LIMITS.impressions),
    position: number(raw.position, "Average position", ONE_DECIMAL, REPORT_LIMITS.position.min, REPORT_LIMITS.position.max),
    auditScore: number(raw.auditScore, "Audit score", WHOLE, 0, REPORT_LIMITS.score),
  };
  if (report.clicks > report.impressions) throw new CaseStudyError("Clicks: there cannot be more clicks than impressions");
  return report;
}

/** The saved report, or the one written in code when none is saved or the saved one is not complete and valid. */
export function readReport(stored: unknown): CaseStudyReportNumbers {
  const report = stored && typeof stored === "object" ? (stored as { report?: unknown }).report : undefined;
  if (report === undefined || report === null) return DEFAULT_REPORT;
  try {
    return cleanReport(report);
  } catch (error) {
    if (!(error instanceof CaseStudyError)) throw error;
    console.warn(`[case-study] the saved report is not valid (${error.message}): showing the one written in code`);
    return DEFAULT_REPORT;
  }
}
