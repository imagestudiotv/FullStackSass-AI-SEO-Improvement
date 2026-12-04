import { QUEUE_PRIORITY, READY_STATES, type QueueCounts, type QueueState } from "./publishing-queue-state";

/**
 * The Planned Articles filter bars (client design, 2026-12-04,
 * repget-publishing-experience-v2.html, filters()). Pure, for the calendar,
 * the Articles tab and the page that reads ?tab=articles&filter=ready.
 *
 *  - The calendar filters by one state, or "all" (planned topics included).
 *  - The Articles tab adds "ready" (to publish + to review), which is what the
 *    banner, the dashboard and the menu count send the customer to.
 */
export const CALENDAR_FILTERS = ["all", "approved", "review", "warning", "scheduled", "published", "planned", "writing"] as const;
export type CalendarFilter = (typeof CALENDAR_FILTERS)[number];

export const ARTICLE_FILTERS = ["ready", "approved", "review", "warning", "published", "all"] as const;
export type ArticleFilter = (typeof ARTICLE_FILTERS)[number];

export function matchesCalendarFilter(state: QueueState, filter: CalendarFilter): boolean {
  return filter === "all" || state === filter;
}

/**
 * Whether an Articles row shows under a filter. A row with no state - a
 * translation, which follows its original - shows under "All articles" only.
 */
export function matchesArticleFilter(state: QueueState | undefined, filter: ArticleFilter): boolean {
  if (filter === "all") return true;
  if (!state) return false;
  return filter === "ready" ? READY_STATES.includes(state) : state === filter;
}

/** How many rows each Articles filter shows, from the page's counts. */
export function articleFilterCount(filter: ArticleFilter, counts: QueueCounts, total: number): number {
  if (filter === "all") return total;
  if (filter === "ready") return counts.approved + counts.review;
  return counts[filter];
}

/** Planned Articles' three tabs, by the value ?tab= names them with. */
export const RESEARCH_TABS = ["calendar", "articles", "keywords"] as const;
export type ResearchTab = (typeof RESEARCH_TABS)[number];

/** A tab from the address (?tab=articles), or null for anything else. */
export function parseResearchTab(value: unknown): ResearchTab | null {
  return typeof value === "string" && (RESEARCH_TABS as readonly string[]).includes(value) ? (value as ResearchTab) : null;
}

/** A filter from the address (?filter=ready), or null for anything else. */
export function parseArticleFilter(value: unknown): ArticleFilter | null {
  return typeof value === "string" && (ARTICLE_FILTERS as readonly string[]).includes(value) ? (value as ArticleFilter) : null;
}

/** Actionable first (QUEUE_PRIORITY), keeping the given order within a state. */
export function sortByQueue<T>(rows: readonly T[], stateOf: (row: T) => QueueState | undefined): T[] {
  const rank = (row: T) => {
    const state = stateOf(row);
    return state ? QUEUE_PRIORITY[state] : Number.MAX_SAFE_INTEGER;
  };
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => rank(a.row) - rank(b.row) || a.index - b.index)
    .map(({ row }) => row);
}
