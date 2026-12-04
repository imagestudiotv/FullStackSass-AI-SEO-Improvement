import type { Locale } from "@/lib/i18n/config";
import { intlTag } from "@/lib/i18n/format";
import { emptyCounts, type QueueCounts, type QueueState } from "@/lib/articles/publishing-queue-state";
import { matchesCalendarFilter, type CalendarFilter } from "@/lib/articles/publishing-filters";

/**
 * The calendar's pure parts (content-calendar.tsx), kept apart from the
 * component so they can be tested without its server actions.
 */

/** Monday-first short weekday names in the reader's language: Mon … Sun, lun … dom. */
export function weekdayNames(locale: Locale): string[] {
  const names = new Intl.DateTimeFormat(intlTag(locale), { weekday: "short" });
  // 1 January 2024 was a Monday; local dates, so no time zone moves the day.
  return Array.from({ length: 7 }, (_, index) => names.format(new Date(2024, 0, 1 + index)));
}

/** "November 2026", "noviembre de 2026": the month the grid shows. */
export function monthLabel(month: Date, locale: Locale): string {
  return month.toLocaleDateString(intlTag(locale), { month: "long", year: "numeric" });
}

/** Reads a YYYY-MM-DD day key back as a local date and names it for the panel heading. */
export function dayLabel(key: string, locale: Locale): string {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(intlTag(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export type CalendarCounts = {
  published: number;
  draft: number;
  ready: number;
  preparing: number;
  generating: number;
  queued: number;
};

/**
 * The states the header reports, counted across the whole plan rather than
 * the visible month: "27 queued" means the pipeline is full, which is not a
 * fact about September.
 *
 * DRAFTS ARE THEIR OWN COUNT. They used to be added to "Published" because
 * both mean the article exists - but a site on manual publishing then read
 * "16 Published" with 12 of them still waiting for approval and nothing of
 * them on the blog (live test 2026-11-29).
 */
export function calendarCounts(
  items: { id: string }[],
  articleByItem: Map<string, { status: string }>,
): CalendarCounts {
  const counts: CalendarCounts = { published: 0, draft: 0, ready: 0, preparing: 0, generating: 0, queued: 0 };
  for (const item of items) {
    const status = articleByItem.get(item.id)?.status;
    if (status === "published") counts.published += 1;
    else if (status === "draft") counts.draft += 1;
    else if (status === "ready") counts.ready += 1;
    else if (status === "preparing") counts.preparing += 1;
    else if (status === "generating" || status === "queued") counts.generating += 1;
    else counts.queued += 1;
  }
  return counts;
}

/*
  The publishing centre's states on the calendar (client design, 2026-12-04,
  repget-publishing-experience-v2.html: calendar(), dayCard()).
*/

/**
 * An article's state when the page's queue has none for it - only possible
 * for an article written after the page loaded - from its own status.
 */
export function stateFromStatus(status: string): QueueState {
  if (status === "published") return "published";
  if (status === "generating" || status === "queued" || status === "preparing") return "writing";
  if (status === "failed") return "warning";
  return "review";
}

/** One plan item's state: its article's, or "planned" while nothing is written. */
export function itemState(
  itemId: string,
  articleByItem: Map<string, { id: string; status: string }>,
  byArticle: Record<string, QueueState>,
): QueueState {
  const article = articleByItem.get(itemId);
  if (!article) return "planned";
  return byArticle[article.id] ?? stateFromStatus(article.status);
}

/** How many plan items are in each state: the calendar filter bar's numbers. */
export function stateCounts(states: readonly QueueState[]): QueueCounts {
  const counts = emptyCounts();
  for (const state of states) counts[state] += 1;
  return counts;
}

/** The order a day cell's tags read in, as the design draws them. */
export const DAY_TAG_ORDER: readonly QueueState[] = ["approved", "review", "warning", "scheduled", "published", "writing", "planned"];

/**
 * A day cell's tags under a filter: one per state present, with its count,
 * in DAY_TAG_ORDER ("1 to publish", "2 to review", "3 Planned").
 */
export function dayTags(states: readonly QueueState[], filter: CalendarFilter = "all"): { state: QueueState; count: number }[] {
  const counts = stateCounts(states.filter((state) => matchesCalendarFilter(state, filter)));
  return DAY_TAG_ORDER.filter((state) => counts[state] > 0).map((state) => ({ state, count: counts[state] }));
}
