import type { QueueState } from "@/lib/articles/publishing-queue-state";
import { QUEUE_PRIORITY } from "@/lib/articles/publishing-queue-state";
import { FREE_FLOW_MAX_ARTICLES, flowDates, openTopicIds, type FlowHold } from "@/lib/plans/free-flow";

import { itemState } from "../content-calendar-shared";

/**
 * Planned Articles' pure parts (planned-articles.tsx), kept apart so they are
 * tested without the component (Daniel's design, 12 Dec 2026,
 * repget-planned-articles-v3.html).
 *
 * The design has four looks: Published, Ready (to publish), Planned and
 * Locked. The publishing queue's seven states (publishing-queue-state.ts)
 * map onto them; the card still names the exact state ("Ready to review",
 * "Needs attention", "Writing") where it differs.
 */

export type Look = "published" | "ready" | "planned" | "locked";

/** The design's look of a queue state. */
export function lookOf(state: QueueState): Exclude<Look, "locked"> {
  if (state === "published") return "published";
  if (state === "approved" || state === "review" || state === "warning" || state === "scheduled") return "ready";
  return "planned";
}

export type Entry<Item> = {
  id: string;
  title: string;
  /** Local day key YYYY-MM-DD, or null for a topic with no date. */
  day: string | null;
  date: Date | null;
  state: QueueState;
  look: Look;
  articleId: string | null;
  /** Written, or being written: the topic is settled (no rename, no removal). */
  started: boolean;
  item: Item;
};

type CalendarLike = { id: string; title: string; targetKeyword?: string | null; scheduledFor: Date | string | null; status: string };
type ArticleLike = { id: string; status: string; calendarItemId: string | null };

/** Local YYYY-MM-DD, used to bucket by day. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${`${date.getMonth() + 1}`.padStart(2, "0")}-${`${date.getDate()}`.padStart(2, "0")}`;
}

export function parseDayKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Every plan item as the page shows it, in date order (undated last).
 *
 * `free` is the Free 3-article flow's count of articles written (deleted and
 * in-progress ones included), or null for a website not in it: then nothing
 * is locked. With it, the next unwritten topics fill the free slots and every
 * later one is locked.
 */
export function buildEntries<Item extends CalendarLike>(
  calendar: readonly Item[],
  articles: readonly ArticleLike[],
  byArticle: Record<string, QueueState>,
  free: { written: number } | null,
): Entry<Item>[] {
  const articleByItem = new Map(articles.filter((article) => article.calendarItemId).map((article) => [article.calendarItemId as string, article]));
  const unwritten = calendar.filter((item) => !articleByItem.has(item.id));
  const open = free ? openTopicIds(unwritten, free.written) : null;

  const entries = calendar.map((item) => {
    const article = articleByItem.get(item.id) ?? null;
    const state = itemState(item.id, articleByItem, byArticle);
    const date = item.scheduledFor ? new Date(item.scheduledFor) : null;
    const locked = Boolean(open && !article && !open.has(item.id));
    return {
      id: item.id,
      // While it is being written the topic, not the planned headline (content-calendar.tsx).
      title: state === "writing" ? (item.targetKeyword ?? item.title) : item.title,
      day: date ? dayKey(date) : null,
      date,
      state,
      look: locked ? "locked" : lookOf(state),
      articleId: article?.id ?? null,
      started: Boolean(article),
      item,
    } satisfies Entry<Item>;
  });

  return entries.sort((a, b) => {
    const at = a.date?.getTime() ?? Number.POSITIVE_INFINITY;
    const bt = b.date?.getTime() ?? Number.POSITIVE_INFINITY;
    return at - bt || QUEUE_PRIORITY[a.state] - QUEUE_PRIORITY[b.state];
  });
}

/**
 * A Free website's calendar with the days the flow will really follow, in
 * place of the stored ones (lib/plans/free-flow.ts flowDates): the next free
 * article tomorrow, then one a day, then the locked ones, from "tomorrow's
 * article" of the bell and the dashboard on. An article written before its
 * topic's day stands on the day it was written. A topic whose article was
 * deleted is gone: it is never written again.
 *
 * Only what the page shows: nothing is stored.
 */
export function flowCalendar<Item extends CalendarLike>(
  calendar: readonly Item[],
  articles: readonly ArticleLike[],
  free: { written: number; hold: FlowHold | null; since: Date | null; writtenOn: Record<string, Date> },
  now: Date = new Date(),
): Item[] {
  const withArticle = new Set(articles.map((article) => article.calendarItemId).filter(Boolean));
  const unwritten = calendar.filter((item) => !withArticle.has(item.id) && item.status === "planned");
  const days = flowDates(unwritten, free.written, free.hold, free.since, now);
  return calendar.flatMap((item) => {
    if (withArticle.has(item.id)) {
      const on = free.writtenOn[item.id];
      const early = on && (!item.scheduledFor || new Date(item.scheduledFor).getTime() > now.getTime());
      return [early ? { ...item, scheduledFor: on } : item];
    }
    const day = days.get(item.id);
    return day ? [{ ...item, scheduledFor: day }] : [];
  });
}

/** What the overview counts: the entries the customer has (not the locked ones). */
export function overviewCounts(entries: readonly Entry<unknown>[]) {
  const open = entries.filter((entry) => entry.look !== "locked");
  return {
    published: open.filter((entry) => entry.look === "published").length,
    ready: open.filter((entry) => entry.look === "ready").length,
    planned: open.filter((entry) => entry.look === "planned").length,
  };
}

/**
 * The Free quota bar's segments: one per free slot, coloured by what is in it
 * (published, ready, planned), grey while the slot is still empty. `written`:
 * the free articles used; one deleted since has no entry but its slot stays
 * taken.
 */
export function quotaSegments(entries: readonly Entry<unknown>[], slots = FREE_FLOW_MAX_ARTICLES, written = 0): ("done" | "ready" | "planned" | "empty")[] {
  const open = entries.filter((entry) => entry.look !== "locked").slice(0, slots);
  const out: ("done" | "ready" | "planned" | "empty")[] = open.map((entry) =>
    entry.look === "published" ? "done" : entry.look === "ready" ? "ready" : "planned",
  );
  const gone = Math.max(0, written - open.filter((entry) => entry.started).length);
  for (let i = 0; i < gone && out.length < slots; i += 1) out.push("planned");
  while (out.length < slots) out.push("empty");
  return out;
}

/**
 * The next step the overview offers: the first article ready to publish, else
 * the first planned one; null when everything is published.
 */
export function nextStep<Item>(entries: readonly Entry<Item>[]): { kind: "review" | "write"; entry: Entry<Item>; ready: number } | null {
  const open = entries.filter((entry) => entry.look !== "locked");
  const ready = open.filter((entry) => entry.look === "ready");
  if (ready.length) return { kind: "review", entry: ready[0], ready: ready.length };
  const planned = open.find((entry) => entry.look === "planned");
  return planned ? { kind: "write", entry: planned, ready: 0 } : null;
}

/**
 * The weeks of the month as the design draws them: from the Monday before the
 * 1st to the Sunday after the last day, whole weeks only.
 */
export function monthDays(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const offset = (first.getDay() + 6) % 7;
  const total = Math.ceil((offset + last.getDate()) / 7) * 7;
  return Array.from({ length: total }, (_, index) => new Date(first.getFullYear(), first.getMonth(), 1 - offset + index));
}

/** The Monday of the week a date is in. */
export function weekStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}

/** Whole local days from b to a. */
export function dayDiff(a: Date, b: Date): number {
  return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86_400_000);
}
