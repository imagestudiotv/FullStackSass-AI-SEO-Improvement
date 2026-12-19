"use client";

import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  MessageSquarePlus,
  Pencil,
  PenLine,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { PublishedLink } from "@/components/articles/published-link";
import { PublishNowButton } from "@/components/articles/publish-now-button";
import { QUEUE_DOT_TONE, QUEUE_TAG_TONE, QueueBadge } from "@/components/articles/queue-badge";
import { QueueFilterBar } from "@/components/articles/queue-filter-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ArticleRow } from "@/lib/articles/actions";
import { generateFromCalendarItem } from "@/lib/articles/actions";
import { localiseFreePlanMessage } from "@/lib/plans/free-plan";
import { CALENDAR_FILTERS, matchesCalendarFilter, sortByQueue, type CalendarFilter } from "@/lib/articles/publishing-filters";
import type { QueueState } from "@/lib/articles/publishing-queue-state";
import { plural } from "@/lib/i18n/format";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import {
  deleteCalendarItem,
  updateCalendarItem,
  type CalendarRow,
} from "@/lib/keywords/actions";
import { intentLabel, topicMetrics } from "@/lib/keywords/labels";
import { cn } from "@/lib/utils";

import { dayLabel, dayTags, itemState, monthLabel, stateCounts, weekdayNames } from "./content-calendar-shared";

/**
 * The content plan as a month calendar.
 *
 * A table answered "what is planned" but not "what is happening this week",
 * which is the question someone actually opens this page with. A date column
 * of thirty rows makes the reader do the work of laying out a month in their
 * head.
 *
 * Weeks start on Monday, matching the reference the client sent and how most
 * of Europe reads a calendar. JavaScript's getDay() puts Sunday at 0, so the
 * offset below is not decorative.
 *
 * THE PUBLISHING CENTRE (client, 2026-12-04, design
 * repget-publishing-experience-v2.html: calendar(), dayCard()): "No one is
 * posting articles because they don't understand ... where to find it." Every
 * item reads in the publishing queue's seven states (publishing-queue-state.ts),
 * a filter bar narrows the month and the day list to one of them, each day
 * names what waits on it ("1 to publish", "2 to review"), and the day list puts
 * what the customer can act on first, with Publish now on the card itself.
 */

/** Monday-first index: Monday 0 … Sunday 6. */
function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Local YYYY-MM-DD, used to bucket items by day. */
function dayKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Six weeks of dates covering the month, padded from the Monday before it
 * starts to the Sunday after it ends, so every grid is the same shape and the
 * page does not jump height between months.
 */
function monthGrid(month: Date): Date[] {
  const first = startOfMonth(month);
  const start = new Date(first);
  start.setDate(first.getDate() - weekdayIndex(first));

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

/** The legend under the grid, as the design lists it. */
const LEGEND: readonly QueueState[] = ["approved", "review", "warning", "scheduled", "planned"];

export function ContentCalendar({
  websiteId,
  calendar,
  articles,
  byArticle = {},
  heading,
  pc,
  t,
  tCommon,
  locale = "en",
}: {
  websiteId: string;
  /** The reader's language, for month and weekday names (lib/i18n/format.ts). */
  locale?: Locale;
  calendar: CalendarRow[];
  articles: ArticleRow[];
  /** Every article's publishing state (lib/articles/publishing-queue.ts), by article id. */
  byArticle?: Record<string, QueueState>;
  /** The card's title and line, beside the month controls as the design has them. */
  heading?: { title: string; description: string };
  /** The publishing centre's words: states, tags, filters, Publish now. */
  pc: PublishingCenterCopy;
  /** This screen's copy, already in the reader's language. */
  t: Messages["app"]["calendar"];
  /** The status vocabulary, kept for callers; the cards read pc.state now. */
  tStatus?: Messages["app"]["status"];
  /** Shared words used on several screens. */
  tCommon: Messages["app"]["common"];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  /** Which item has its instructions box open, and what is typed in it. */
  const [notesId, setNotesId] = useState<string | null>(null);
  /**
   * The day whose articles are listed beside the calendar. Null until a day is
   * clicked, so the panel starts on today rather than an arbitrary date.
   */
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState("");
  /** The status filter: narrows the month's tags, the day list and the undated items alike. */
  const [filter, setFilter] = useState<CalendarFilter>("all");

  const articleByItem = useMemo(
    () =>
      new Map(
        articles
          .filter((article) => article.calendarItemId)
          .map((article) => [article.calendarItemId as string, article]),
      ),
    [articles],
  );

  /** Every item's state, once: tags, filters, cards and sorting all read it. */
  const stateById = useMemo(
    () => new Map(calendar.map((item) => [item.id, itemState(item.id, articleByItem, byArticle)])),
    [calendar, articleByItem, byArticle],
  );
  const stateOf = (item: CalendarRow): QueueState => stateById.get(item.id) ?? "planned";
  const shown = (item: CalendarRow) => matchesCalendarFilter(stateOf(item), filter);

  /**
   * Items bucketed by day. Undated items are collected separately rather than
   * dropped — a topic added by hand has no date and would otherwise vanish
   * from the only view of the plan.
   */
  const { byDay, undated } = useMemo(() => {
    const map = new Map<string, CalendarRow[]>();
    const loose: CalendarRow[] = [];

    for (const item of calendar) {
      if (!item.scheduledFor) {
        loose.push(item);
        continue;
      }
      const key = dayKey(new Date(item.scheduledFor));
      const list = map.get(key);
      if (list) list.push(item);
      else map.set(key, [item]);
    }
    return { byDay: map, undated: loose };
  }, [calendar]);

  /** The filter bar's numbers: across the whole plan, not the visible month. */
  const counts = useMemo(() => stateCounts([...stateById.values()]), [stateById]);
  const weekdays = useMemo(() => weekdayNames(locale), [locale]);

  const days = useMemo(() => monthGrid(month), [month]);
  const today = new Date();
  const selectedKey = selectedDay ?? dayKey(today);
  /** The chosen day, filtered, what can be acted on first (QUEUE_PRIORITY). */
  const dayItems = sortByQueue((byDay.get(selectedKey) ?? []).filter(shown), stateOf);
  const undatedShown = sortByQueue(undated.filter(shown), stateOf);

  function shiftMonth(delta: number) {
    setMonth((current) => {
      const next = new Date(current);
      next.setMonth(current.getMonth() + delta);
      return startOfMonth(next);
    });
  }

  function goToday() {
    setMonth(startOfMonth(new Date()));
    setSelectedDay(null);
  }

  function saveTitle(id: string) {
    const title = draft.trim();
    setEditingId(null);
    if (!title) return;

    startTransition(async () => {
      const result = await updateCalendarItem(websiteId, id, { title });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  function saveNotes(id: string) {
    const note = draftNotes;
    setNotesId(null);
    startTransition(async () => {
      const result = await updateCalendarItem(websiteId, id, {
        customInstructions: note,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(t.savedInstructions);
      router.refresh();
    });
  }

  function remove(id: string) {
    setBusyId(id);
    startTransition(async () => {
      const result = await deleteCalendarItem(websiteId, id);
      setBusyId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(t.removedFromPlan);
      router.refresh();
    });
  }

  function write(id: string) {
    setBusyId(id);
    startTransition(async () => {
      const result = await generateFromCalendarItem(websiteId, id);
      setBusyId(null);
      if (!result.ok) {
        // A Free refusal in the reader's language (lib/plans/free-plan.ts).
        toast.error(localiseFreePlanMessage(result.error, locale));
        return;
      }
      toast.success(t.writingStarted);
      router.refresh();
    });
  }

  /** The eye beside an article's main action: opens the article page. */
  function previewLink(href: string) {
    return (
      <Button asChild variant="outline" size="icon-sm" className="size-8">
        <Link href={href} aria-label={pc.preview} title={pc.preview}>
          <Eye className="size-4" aria-hidden="true" />
        </Link>
      </Button>
    );
  }

  /** One card in the day list, as the design's dayCard(). */
  function renderItem(item: CalendarRow) {
    const article = articleByItem.get(item.id);
    const state = stateOf(item);
    const busy = busyId === item.id;
    const href = article ? `/websites/${websiteId}/articles/${article.id}` : null;

    /**
     * Writing has started, so the topic is settled.
     *
     * A model is already part-way through an outline against this title; a
     * rename or a reschedule now would produce an article that does not match
     * its own calendar entry, and cancelling would bill for work thrown away.
     * The card says so rather than offering controls that would fail.
     */
    const inProgress =
      article?.status === "generating" || article?.status === "queued";
    /** Nothing written yet: still fully editable. */
    const editable = !article;
    const metrics = !article ? topicMetrics(item.difficulty, item.volume, t) : null;

    return (
      <article
        key={item.id}
        data-state={state}
        className={cn(
          "rounded-lg border bg-card p-2.5 text-left",
          // The design's edges: green for ready to publish, the accent for what to review.
          state === "approved" &&
            "border-emerald-200 bg-emerald-50/40 shadow-[inset_3px_0_0_var(--color-emerald-500)] dark:border-emerald-900 dark:bg-emerald-950/20",
          (state === "review" || state === "warning") &&
            "border-orange-200 bg-orange-50/40 shadow-[inset_3px_0_0_var(--primary)] dark:border-primary/30 dark:bg-primary/5",
        )}
      >
        <QueueBadge state={state} label={pc.state[state]} />

        {editingId === item.id ? (
          <Input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => saveTitle(item.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter") saveTitle(item.id);
              if (event.key === "Escape") setEditingId(null);
            }}
            className="mt-1.5 h-7 text-xs"
          />
        ) : inProgress ? (
          /**
           * The topic, not the title. The headline is part of what is being
           * written, so presenting the planned one as final would show the
           * customer something that is about to change.
           */
          <h3 className="mt-1.5 mb-1 line-clamp-2 text-xs font-semibold">
            {item.targetKeyword ?? item.title}
          </h3>
        ) : href ? (
          <h3 className="mt-1.5 mb-1 text-xs font-semibold">
            <Link href={href} className="line-clamp-3 hover:underline">
              {item.title}
            </Link>
          </h3>
        ) : (
          <h3 className="mt-1.5 mb-1 line-clamp-3 text-xs font-semibold">{item.title}</h3>
        )}

        {/*
          A planned topic's metrics (an unmeasured difficulty is a dash,
          lib/keywords/labels.ts) and intent; a written article's state in a
          sentence ("Approved and not yet published").
        */}
        <p className="text-xs text-muted-foreground">
          {state === "planned"
            ? [metrics, item.intent ? intentLabel(item.intent, tCommon) : null].filter(Boolean).join(" · ") || pc.stateHelp.planned
            : pc.stateHelp[state]}
        </p>

        {inProgress ? (
          <p className="mt-2 rounded-md bg-muted/60 px-2 py-1.5 text-xs leading-snug text-muted-foreground">
            {tCommon.articleInProgress}
          </p>
        ) : null}

        {/* What to do with it, the main action first and full width (dayCard()). */}
        {article && href ? (
          state === "approved" ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <PublishNowButton websiteId={websiteId} articleId={article.id} title={item.title} copy={pc} className="h-8 flex-1" />
              {previewLink(href)}
            </div>
          ) : state === "review" ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Button asChild size="sm" className="h-8 flex-1">
                <Link href={href}>
                  <ArrowRight className="size-4" aria-hidden="true" />
                  {pc.reviewPublish}
                </Link>
              </Button>
              {previewLink(href)}
            </div>
          ) : state === "warning" ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-8 flex-1 border-orange-200 bg-orange-50 text-primary hover:bg-orange-100 hover:text-primary dark:border-primary/30 dark:bg-primary/10"
              >
                <Link href={href}>
                  <AlertTriangle className="size-4" aria-hidden="true" />
                  {pc.reviewIssue}
                </Link>
              </Button>
              {previewLink(href)}
            </div>
          ) : state === "scheduled" ? (
            <div className="mt-2.5 flex items-center gap-1.5">
              <Button asChild variant="outline" size="sm" className="h-8">
                <Link href={href}>
                  <Clock className="size-4" aria-hidden="true" />
                  {pc.viewSchedule}
                </Link>
              </Button>
            </div>
          ) : state === "published" ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <Button asChild variant="outline" size="sm" className="h-8">
                <Link href={href}>
                  <Eye className="size-4" aria-hidden="true" />
                  {pc.viewArticle}
                </Link>
              </Button>
              <PublishedLink url={article.liveUrl} copy={pc} />
            </div>
          ) : null
        ) : null}

        {/*
          A planned topic keeps every control it had: write it now, change the
          topic, add instructions, take it off the plan. Always visible - there
          is no hover on a touch screen.
        */}
        {editable ? (
          <div className="mt-2 flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => write(item.id)}
              className="h-9 px-3 text-xs"
            >
              {busy ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <PenLine className="size-3" />
              )}
              {tCommon.write}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t.changeTopic}
              title={t.changeTopic}
              disabled={pending}
              onClick={() => {
                setEditingId(item.id);
                setDraft(item.title);
              }}
              className="size-9 p-2"
            >
              <Pencil className="size-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t.addInstructions}
              title={t.addInstructions}
              disabled={pending}
              onClick={() => {
                setNotesId(item.id);
                setDraftNotes(item.customInstructions ?? "");
              }}
              className={cn(
                "size-9 p-2",
                // A filled-in note is worth seeing at a glance.
                item.customInstructions && "text-primary opacity-100",
              )}
            >
              <MessageSquarePlus className="size-3" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t.removeFromPlan}
              title={t.removeFromPlan}
              disabled={pending}
              onClick={() => remove(item.id)}
              className="size-9 p-2 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3" />
            </Button>
          </div>
        ) : null}

        {notesId === item.id ? (
          <textarea
            autoFocus
            rows={3}
            value={draftNotes}
            onChange={(event) => setDraftNotes(event.target.value)}
            onBlur={() => saveNotes(item.id)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setNotesId(null);
            }}
            placeholder={t.instructionsPlaceholder}
            className="mt-1.5 w-full rounded border border-input bg-transparent p-1.5 text-xs outline-none focus-visible:border-ring"
          />
        ) : null}
      </article>
    );
  }

  const filterOptions = CALENDAR_FILTERS.map((value) => ({
    value,
    label: value === "all" ? pc.all : pc.state[value],
    count: value === "all" ? calendar.length : counts[value],
  }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {heading ? (
          <div className="min-w-0">
            <h2 className="text-base font-semibold">{heading.title}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{heading.description}</p>
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-9"
            aria-label={t.previousMonth}
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-24 text-center text-xs font-semibold sm:min-w-28 sm:text-sm">
            {monthLabel(month, locale)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-9"
            aria-label={t.nextMonth}
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-9" onClick={goToday}>
            {pc.today}
          </Button>
        </div>
      </div>

      <QueueFilterBar options={filterOptions} value={filter} onChange={setFilter} label={pc.filterLabel} />

      {/*
        Calendar and day list side by side, stacked on a narrower screen with
        the day list under the month (the design's 800px rule).

        Every article used to render inside its own date cell, so a day with
        four of them stretched that row and left the rest of the week mostly
        empty. The grid shows what waits on each day; picking a day lists its
        articles in full beside it.
      */}
      <div className="grid items-start gap-4 pt-1 lg:grid-cols-[minmax(0,2.1fr)_minmax(17rem,1fr)]">
        <div className="min-w-0">
          <div className="grid grid-cols-7 overflow-hidden rounded-md border-t border-l">
            {weekdays.map((day) => (
              <div
                key={day}
                className="border-r border-b bg-muted/40 px-0.5 py-2 text-center text-[0.65rem] text-muted-foreground"
              >
                {day}
              </div>
            ))}

            {days.map((date) => {
              const key = dayKey(date);
              const items = (byDay.get(key) ?? []).filter(shown);
              const tags = dayTags(items.map(stateOf));
              const inMonth = date.getMonth() === month.getMonth();
              const isToday = sameDay(date, today);
              const isSelected = selectedKey === key;

              return (
                <button
                  key={date.toISOString()}
                  type="button"
                  onClick={() => setSelectedDay(key)}
                  aria-pressed={isSelected}
                  aria-label={`${dayLabel(key, locale)}, ${plural(pc.dayArticles, items.length)}`}
                  className={cn(
                    "flex min-h-[70px] min-w-0 flex-col items-center gap-[3px] border-r border-b bg-card px-px py-1 text-center transition-colors sm:min-h-[84px] sm:px-[3px] sm:py-[7px]",
                    "hover:bg-muted/50 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring",
                    !inMonth && "bg-muted/40 text-muted-foreground",
                    // Outlined in the accent, as the design: findable in a grid of forty-two cells.
                    isSelected && "bg-orange-50/70 ring-[1.5px] ring-inset ring-primary dark:bg-primary/10",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-[22px] shrink-0 place-items-center rounded-full text-[0.7rem]",
                      isToday && "bg-primary font-semibold text-primary-foreground",
                    )}
                  >
                    {date.getDate()}
                  </span>

                  {/*
                    One tag per state on this day, with its count: four
                    planned topics read "4 Planned", not the same word four
                    times; what waits on the customer comes first.
                  */}
                  {tags.length > 0 ? (
                    <span className="flex w-full flex-wrap content-start justify-center gap-[3px]">
                      {tags.map(({ state, count }) => (
                        <span
                          key={state}
                          data-state={state}
                          className={cn(
                            "max-w-full truncate rounded-[3px] px-0.5 py-px text-[8px] leading-snug sm:px-1 sm:text-[9px]",
                            QUEUE_TAG_TONE[state],
                          )}
                        >
                          {plural(pc.dayTag[state], count)}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap gap-3 text-[0.65rem] text-muted-foreground">
            {LEGEND.map((state) => (
              <span key={state} className="inline-flex items-center gap-1">
                <i className={cn("inline-block size-[7px] rounded-full", QUEUE_DOT_TONE[state])} aria-hidden="true" />
                {pc.state[state]}
              </span>
            ))}
          </div>
        </div>

        {/*
          The chosen day, in full, what the customer can act on first.

          Header carries the count as well as the date, so the panel says what
          it is showing even when a day holds several articles and the list
          runs past the fold.
        */}
        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2 border-b pb-2">
            <p className="text-sm font-semibold">
              {/*
                Parsed part by part, not with new Date(key). A bare "YYYY-MM-DD"
                is read as UTC, so west of Greenwich the heading would name the
                previous day while the grid highlighted the right one.
              */}
              {dayLabel(selectedKey, locale)}
            </p>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {plural(pc.dayArticles, dayItems.length)}
            </span>
          </div>
          {dayItems.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
              {filter === "all" ? tCommon.nothingPlanned : pc.dayEmptyFiltered}
            </p>
          ) : (
            <div className="flex max-h-[420px] flex-col gap-2 overflow-auto pr-0.5 [scrollbar-width:thin] lg:max-h-[560px]">
              {dayItems.map(renderItem)}
            </div>
          )}
        </div>
      </div>

      {undatedShown.length > 0 ? (
        <div className="space-y-2 pt-2">
          <p className="text-sm font-medium">{tCommon.notScheduled}</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {undatedShown.map(renderItem)}
          </div>
        </div>
      ) : null}
    </div>
  );
}
