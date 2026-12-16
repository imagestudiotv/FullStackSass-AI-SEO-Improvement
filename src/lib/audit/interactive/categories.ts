import type { Issue, Severity } from "@/lib/audit/rules";

import type { ExtraIssue } from "./checks";
import { AUDIT_CATEGORIES, type AuditCategory, type CategoryResult, type ReportFinding } from "./types";
import type { SpeedResult } from "./speed-source";

/**
 * Categories, scores and the free/locked split of the interactive audit.
 *
 * Pure: no database, no network, so all of it is unit-tested
 * (categories.test.ts).
 */

/** Every rule type, by the category its card shows it under. A type not listed is Technical. */
export const CATEGORY_OF: Record<string, AuditCategory> = {
  // Technical: can search engines reach and index the site.
  noindex: "technical",
  broken_page: "technical",
  unreachable_page: "technical",
  missing_canonical: "technical",
  missing_lang: "technical",
  no_https: "technical",
  no_robots_txt: "technical",
  no_sitemap_declared: "technical",
  no_viewport: "technical",
  // On-page: what a search result shows.
  missing_title: "onpage",
  title_too_long: "onpage",
  title_too_short: "onpage",
  missing_meta_description: "onpage",
  meta_description_too_long: "onpage",
  meta_description_too_short: "onpage",
  missing_h1: "onpage",
  multiple_h1: "onpage",
  duplicate_title: "onpage",
  duplicate_meta_description: "onpage",
  // Content: what is on the page and how it is connected.
  thin_content: "content",
  images_missing_alt: "content",
  no_internal_links: "content",
  // Speed.
  large_page: "speed",
  slow_lcp: "speed",
  layout_shift: "speed",
  blocking_time: "speed",
  // AI search readiness.
  ai_crawlers_blocked: "ai",
  no_structured_data: "ai",
  no_llms_txt: "ai",
  few_answer_headings: "ai",
  entity_unclear: "ai",
  entity_no_sameas: "ai",
  // Local.
  local_no_business_schema: "local",
  local_no_phone: "local",
  local_no_address: "local",
  local_no_maps_link: "local",
  local_nap_mismatch: "local",
};

export function categoryOf(type: string): AuditCategory {
  return CATEGORY_OF[type] ?? "technical";
}

/** How much each category counts toward the overall score; renormalised over the scored ones. */
export const CATEGORY_WEIGHT: Record<AuditCategory, number> = {
  technical: 25,
  onpage: 20,
  content: 20,
  speed: 10,
  ai: 15,
  local: 10,
};

/** The classic audit's per-page weights (lib/audit/rules.ts), so the same problem costs the same. */
const PAGE_WEIGHT: Record<Severity, number> = { critical: 25, warning: 8, info: 2 };
/** A site-wide fact weighs more than one page's problem: it is true of every page. */
const SITE_WEIGHT: Record<Severity, number> = { critical: 30, warning: 12, info: 4 };

export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/**
 * The points one finding takes off its area: a page-level one its weight times
 * the share of pages it affects, a site-level one its full site weight. The
 * estimate (plan.ts) gives exactly these points back.
 */
export function findingPenalty(finding: Pick<ReportFinding, "scope" | "severity" | "pageCount">, pagesChecked: number): number {
  const pages = Math.max(pagesChecked, 1);
  return finding.scope === "site" ? SITE_WEIGHT[finding.severity] : (PAGE_WEIGHT[finding.severity] * Math.min(finding.pageCount, pages)) / pages;
}

/** Pages listed under one finding before "and N more". */
const URLS_PER_FINDING = 3;

/**
 * Groups the classic per-page issues and the extra checks into one finding
 * per type, most serious first (category weight breaks ties, then the number
 * of pages).
 */
export function groupFindings(issues: Issue[], extras: ExtraIssue[]): ReportFinding[] {
  const groups = new Map<string, ReportFinding>();
  const all: (ExtraIssue | (Issue & { scope?: undefined; params?: undefined }))[] = [...issues, ...extras];
  for (const issue of all) {
    const existing = groups.get(issue.type);
    if (existing) {
      existing.pageCount += 1;
      if (issue.url && existing.urls.length < URLS_PER_FINDING && !existing.urls.includes(issue.url)) existing.urls.push(issue.url);
      // The worst occurrence decides the severity.
      if (SEVERITY_RANK[issue.severity] < SEVERITY_RANK[existing.severity]) existing.severity = issue.severity;
      continue;
    }
    groups.set(issue.type, {
      type: issue.type,
      category: categoryOf(issue.type),
      severity: issue.severity,
      scope: issue.scope ?? "page",
      detail: issue.detail,
      ...(issue.params ? { params: issue.params } : {}),
      urls: issue.url ? [issue.url] : [],
      pageCount: 1,
    });
  }
  return [...groups.values()].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      CATEGORY_WEIGHT[b.category] - CATEGORY_WEIGHT[a.category] ||
      b.pageCount - a.pageCount,
  );
}

const emptyCounts = (): Record<Severity, number> => ({ critical: 0, warning: 0, info: 0 });

/**
 * One score per category: 100 minus the penalties of its findings. A
 * page-level finding costs its weight times the share of pages it affects
 * (the classic score's per-page normalising); a site-level one costs its full
 * site weight. Speed has no score without a speed test: a heavy-HTML finding
 * alone is not a speed measurement, so it is listed but not scored.
 */
export function scoreCategories(findings: ReportFinding[], pagesChecked: number, speed: SpeedResult): CategoryResult[] {
  return AUDIT_CATEGORIES.map((category) => {
    const own = findings.filter((finding) => finding.category === category);
    const counts = emptyCounts();
    let penalty = 0;
    for (const finding of own) {
      counts[finding.severity] += 1;
      penalty += findingPenalty(finding, pagesChecked);
    }
    if (category === "speed") {
      return { category, score: speed.available ? clampScore(speed.performance) : null, counts };
    }
    return { category, score: clampScore(100 - penalty), counts };
  });
}

export function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** The overall score: the categories' weighted average, over the ones that have a score. */
export function overallScore(categories: CategoryResult[]): number {
  let total = 0;
  let weight = 0;
  for (const result of categories) {
    if (result.score === null) continue;
    total += result.score * CATEGORY_WEIGHT[result.category];
    weight += CATEGORY_WEIGHT[result.category];
  }
  return weight === 0 ? 0 : clampScore(total / weight);
}

/**
 * Which findings a visitor without a paid plan sees in full: `limit` of them
 * (PUBLIC_ISSUE_LIMIT), chosen so the worst finding of each category comes
 * first - a free report that shows one real problem per area is a better
 * demonstration than five variations of one - then the rest by importance.
 * Returns the indexes into `findings`, in display order.
 */
export function freeFindingIndexes(findings: ReportFinding[], limit: number): Set<number> {
  const chosen = new Set<number>();
  if (limit <= 0) return chosen;
  const firstOfCategory = new Map<AuditCategory, number>();
  findings.forEach((finding, index) => {
    if (!firstOfCategory.has(finding.category)) firstOfCategory.set(finding.category, index);
  });
  const leaders = [...firstOfCategory.values()].sort(
    (a, b) => SEVERITY_RANK[findings[a].severity] - SEVERITY_RANK[findings[b].severity] || a - b,
  );
  for (const index of leaders) {
    if (chosen.size >= limit) break;
    chosen.add(index);
  }
  for (let index = 0; index < findings.length && chosen.size < limit; index += 1) chosen.add(index);
  return chosen;
}
