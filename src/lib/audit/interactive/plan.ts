import type { Severity } from "@/lib/audit/rules";

import { CATEGORY_WEIGHT, clampScore, findingPenalty, SEVERITY_RANK } from "./categories";
import type { AuditCategory, InteractiveReport } from "./types";

/**
 * The fix-first plan and the estimated score of the interactive audit
 * (16 Dec ticket). Pure, and small enough for the browser: the report page
 * works the estimate out again when a visitor unticks a fix or sets a finding
 * aside (report-view.tsx).
 */

export type Band = "good" | "fair" | "poor";

export function bandOf(score: number): Band {
  return score >= 80 ? "good" : score >= 50 ? "fair" : "poor";
}

/** How long a fix usually takes, the same for any website system. */
export type Effort = "minutes" | "hour" | "longer";

/** The classic checks keep what lib/audit/fixes.ts says; the interactive audit's own are added here. */
const EFFORT: Record<string, Effort> = {
  noindex: "minutes",
  broken_page: "hour",
  unreachable_page: "hour",
  missing_canonical: "minutes",
  missing_lang: "minutes",
  no_https: "hour",
  no_robots_txt: "minutes",
  no_sitemap_declared: "minutes",
  no_viewport: "longer",
  missing_title: "minutes",
  title_too_long: "minutes",
  title_too_short: "minutes",
  missing_meta_description: "minutes",
  meta_description_too_long: "minutes",
  meta_description_too_short: "minutes",
  missing_h1: "minutes",
  multiple_h1: "minutes",
  duplicate_title: "minutes",
  duplicate_meta_description: "minutes",
  thin_content: "longer",
  images_missing_alt: "hour",
  no_internal_links: "minutes",
  large_page: "hour",
  slow_lcp: "hour",
  layout_shift: "hour",
  blocking_time: "longer",
  ai_crawlers_blocked: "minutes",
  no_structured_data: "hour",
  no_llms_txt: "hour",
  few_answer_headings: "longer",
  entity_unclear: "minutes",
  entity_no_sameas: "minutes",
  local_no_business_schema: "hour",
  local_no_phone: "minutes",
  local_no_address: "minutes",
  local_no_maps_link: "minutes",
  local_nap_mismatch: "minutes",
};

export const FINDING_TYPES = Object.keys(EFFORT);

export function effortOf(type: string): Effort {
  return EFFORT[type] ?? "hour";
}

export const PLAN_BUCKETS = ["week", "weeks", "month", "later"] as const;
export type PlanBucket = (typeof PLAN_BUCKETS)[number];

/**
 * When to do a fix: serious and quick first. A critical problem starts this
 * week unless it is a long job; a suggestion that takes time waits.
 */
export function bucketOf(severity: Severity, effort: Effort): PlanBucket {
  if (severity === "critical") return effort === "longer" ? "weeks" : "week";
  if (severity === "warning") return effort === "minutes" ? "week" : effort === "hour" ? "weeks" : "month";
  return effort === "minutes" ? "month" : "later";
}

/** One area as the estimate needs it: the points its findings took off, or a score of its own (Speed: the test's). */
export type ScoreBase = { category: AuditCategory; penalty: number | null; score: number | null };

/** How many fixes the second dial counts. */
export const FIRST_FIXES = 5;

/**
 * The report's scoring, ready to be worked out again with some findings
 * fixed. Null when today's scoring does not give the report's own score (a
 * report stored under older rules): no estimate is better than one that
 * starts from another number.
 */
export function scoreBase(report: Pick<InteractiveReport, "categories" | "findings" | "pagesChecked" | "overall">): ScoreBase[] | null {
  const base = report.categories.map((result): ScoreBase => {
    if (result.category === "speed" || result.score === null) return { category: result.category, penalty: null, score: result.score };
    const penalty = report.findings.filter((finding) => finding.category === result.category).reduce((sum, finding) => sum + findingPenalty(finding, report.pagesChecked), 0);
    return { category: result.category, penalty, score: result.score };
  });
  return estimateScore(base, []) === report.overall ? base : null;
}

/**
 * The overall score with these findings fixed: their points go back to their
 * area, and the areas are weighted exactly as in overallScore
 * (categories.ts). Speed is a measurement, so a fix there changes nothing
 * until it is measured again.
 */
export function estimateScore(base: ScoreBase[], fixed: { category: AuditCategory; cost: number }[]): number {
  let total = 0;
  let weight = 0;
  for (const area of base) {
    if (area.score === null) continue;
    const back = fixed.reduce((sum, finding) => sum + (finding.category === area.category ? finding.cost : 0), 0);
    const score = area.penalty === null ? area.score : clampScore(100 - Math.max(0, area.penalty - back));
    total += score * CATEGORY_WEIGHT[area.category];
    weight += CATEGORY_WEIGHT[area.category];
  }
  return weight === 0 ? 0 : clampScore(total / weight);
}

const BUCKET_RANK: Record<PlanBucket, number> = { week: 0, weeks: 1, month: 2, later: 3 };

/** What fixing one finding adds to the overall score, before rounding. Nothing for Speed, which is measured. */
const gainOf = (finding: { category: AuditCategory; cost: number }) => (finding.category === "speed" ? 0 : finding.cost * CATEGORY_WEIGHT[finding.category]);

/** In the plan's order: by when, then the most serious, then the one that moves the score most. */
export function inPlanOrder<T extends { bucket: PlanBucket; severity: Severity; category: AuditCategory; cost: number }>(findings: T[]): T[] {
  return [...findings].sort((a, b) => BUCKET_RANK[a.bucket] - BUCKET_RANK[b.bucket] || SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || gainOf(b) - gainOf(a));
}
