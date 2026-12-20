"use client";

import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { LineIcon, UnlockDialog, type UnlockTopic } from "@/components/free-plan/unlock-dialog";
import { PublishedLink } from "@/components/articles/published-link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ArticleRow } from "@/lib/articles/actions";
import { generateFromCalendarItem } from "@/lib/articles/actions";
import { CALENDAR_FILTERS, matchesCalendarFilter, type CalendarFilter } from "@/lib/articles/publishing-filters";
import type { QueueState } from "@/lib/articles/publishing-queue-state";
import type { Locale } from "@/lib/i18n/config";
import { countForm, type Dec12S2Copy } from "@/lib/i18n/dec12-s2";
import type { Dec16FreeFlowCopy } from "@/lib/i18n/dec16-free-flow";
import { format, intlTag, plural } from "@/lib/i18n/format";
import type { Messages } from "@/lib/i18n/messages";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import { deleteCalendarItem, updateCalendarItem, type CalendarRow } from "@/lib/keywords/actions";
import type { FlowHold } from "@/lib/plans/free-flow";
import { localiseFreePlanMessage } from "@/lib/plans/free-plan";
import { publishArticle } from "@/lib/publishing/actions";

import { weekdayNames } from "../content-calendar-shared";
import {
  buildEntries,
  dayDiff,
  dayKey,
  monthDays,
  nextStep,
  overviewCounts,

  quotaSegments,
  weekStart,
  type Entry,
  type Look,
} from "./planned-articles-model";
import styles from "./planned-articles.module.css";

/**
 * PLANNED ARTICLES, Daniel's design of 12 Dec 2026
 * (repget-planned-articles-v3.html), ported 1:1: the page head, the overview
 * (the next step, and Free's "publishing slots" or the paid metrics), the
 * Calendar / List view tabs (Upcoming / Month on a phone, with the week
 * strip), the month with its event chips, the "Publishing queue", the quiet
 * locked section and the upgrade dialog.
 *
 * Every action is the app's own: Write now (generateFromCalendarItem),
 * Review & publish and View article (the article page), Publish now
 * (publishArticle), and in each planned topic's "More" menu: change the
 * topic, add instructions, remove it from the plan.
 *
 * The tab row is the design's alone (13 Dec 2026, owner: "no function may
 * be left unimplemented"): what the page's old Articles and Opportunities
 * tabs held lives in List view (and the phone's Upcoming), as two sections
 * in the queue's card style after it - every article with its filter and
 * actions, then the Opportunities with Refresh in their head. The state
 * filter of the plan sits in the calendar's controls, and in the queue's
 * head wherever the calendar is not shown.
 *
 * The design's prototype-only parts are left out: the "Preview as" switch,
 * the footnote and the simulated publish/write dialogs.
 */

/** List view's sections, by the ?tab= value that opens them (page.tsx). */
export const LIST_SECTION_IDS = { articles: "planned-all-articles", keywords: "planned-topic-ideas" } as const;

/** A section of List view after the queue: a heading in the design's card style and the app's own panel. */
export type ListSection = { title: string; help: string; count: number; body: ReactNode };

export type FreeFlowView = {
  /** Articles the website has used of its free ones (deleted and in-progress ones included). */
  written: number;
  /** Why nothing new is written now, or null. */
  hold: FlowHold | null;
  /** The free publishing slots: 3. */
  slots: number;
  /** Nothing waits on the customer: their article is still with the RepGet team. */
  team?: boolean;
};

type Props = {
  websiteId: string;
  locale: Locale;
  calendar: CalendarRow[];
  articles: ArticleRow[];
  byArticle: Record<string, QueueState>;
  /** The Free 3-article flow; null for a paid website (the paid overview, nothing locked). */
  free: FreeFlowView | null;
  copy: Dec12S2Copy;
  /** The last free article with the team, and the free topics after the next one (dec16-free-flow.ts). */
  last: Pick<Dec16FreeFlowCopy, "subTeamLast" | "heldLater">;
  pc: PublishingCenterCopy;
  tCalendar: Messages["app"]["calendar"];
  tCommon: Messages["app"]["common"];
  /** "Research before writing" is on for this website. */
  research: boolean;
  /** The view it opens on: List view for ?tab=articles and ?tab=keywords, the calendar otherwise. */
  initialView?: "calendar" | "list";
  /** Starter: the calendar comes with Grow (lib/plans/starter.ts). Its tab is a locked link there, and the list holds every topic from this month on. */
  calendarLocked?: { label: string; href: string } | null;
  /** The List view section brought into view on opening (?tab=articles / ?tab=keywords), or none. */
  focus?: keyof typeof LIST_SECTION_IDS | null;
  /** In place of the calendar and the queue while there is no plan yet. */
  planEmpty?: ReactNode;
  /** Every article of the website, its filter and its actions (List view). waiting: articles ready for the customer. */
  articlesSection?: ListSection & { waiting: number };
  /** Research's keywords, to add to and remove from the plan (List view), with Refresh in its head. */
  ideasSection?: ListSection;
  refresh: { label: string; busy: boolean; disabled: boolean; onClick: () => void };
  /** Render tests: the day the page treats as today. */
  today?: Date;
};

const cx = (...names: (string | false | null | undefined)[]) =>
  names
    .filter(Boolean)
    .map((name) => styles[name as string] ?? "")
    .join(" ");

const GLYPH: Record<Look, "circlecheck" | "file" | "clock" | "lock"> = { published: "circlecheck", ready: "file", planned: "clock", locked: "lock" };

/** The design's icons not in the dialog's set. */
function Icon({ name, className }: { name: string; className?: string }) {
  const paths: Record<string, ReactNode> = {
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    list: <path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1" />,
    eye: (
      <>
        <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    pen: <path d="m5 16 11-11 3 3-11 11-4 1zM14 7l3 3M13 21h7" />,
    shield: (
      <>
        <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
    "chevron-left": <path d="m15 6-6 6 6 6" />,
    "chevron-right": <path d="m9 6 6 6-6 6" />,
    "chevron-down": <path d="m6 9 6 6 6-6" />,
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
  };
  if (name in paths)
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
        {paths[name]}
      </svg>
    );
  return <LineIcon name={name as "lock"} className={className} />;
}

export function PlannedArticles({
  websiteId,
  locale,
  calendar,
  articles,
  byArticle,
  free,
  copy,
  last,
  pc,
  tCalendar,
  tCommon,
  research,
  initialView = "calendar",
  calendarLocked = null,
  focus = null,
  planEmpty = null,
  articlesSection,
  ideasSection,
  refresh,
  today: todayProp,
}: Props) {
  const router = useRouter();
  const t = copy.page;
  const [pending, startTransition] = useTransition();
  const today = useMemo(() => {
    const now = todayProp ?? new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, [todayProp]);
  const [selected, setSelected] = useState<Date>(today);
  const [month, setMonth] = useState<Date>(new Date(today.getFullYear(), today.getMonth(), 1));
  const [expanded, setExpanded] = useState(false);
  const [desktopAgenda, setDesktopAgenda] = useState(initialView === "list");
  const [mobileMonth, setMobileMonth] = useState(false);
  const [filter, setFilter] = useState<CalendarFilter>("all");
  const [dialog, setDialog] = useState<{ open: boolean; topic: UnlockTopic | null }>({ open: false, topic: null });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; kind: "title" | "notes"; value: string } | null>(null);

  /* ?tab=articles / ?tab=keywords: List view, brought to that section once it is drawn. */
  useEffect(() => {
    if (!focus) return;
    document.getElementById(LIST_SECTION_IDS[focus])?.scrollIntoView({ block: "start" });
  }, [focus]);

  const mode = free ? "free" : "paid";
  const tag = intlTag(locale);
  const fmt = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(tag, options).format(date);

  const all = useMemo(() => buildEntries(calendar, articles, byArticle, free ? { written: free.written } : null), [calendar, articles, byArticle, free]);
  /** Where each published article can be read on the website; none for one whose address is not known. */
  const liveUrls = useMemo(() => new Map(articles.map((article) => [article.id, article.liveUrl])), [articles]);
  const entries = useMemo(() => all.filter((entry) => matchesCalendarFilter(entry.state, filter)), [all, filter]);
  const byDay = useMemo(() => {
    const map = new Map<string, Entry<CalendarRow>[]>();
    for (const entry of entries) {
      if (!entry.day) continue;
      map.set(entry.day, [...(map.get(entry.day) ?? []), entry]);
    }
    return map;
  }, [entries]);
  const lockedTotal = all.filter((entry) => entry.look === "locked").length;
  const counts = overviewCounts(all);
  const step = nextStep(all);
  const weekdays = useMemo(() => weekdayNames(locale), [locale]);

  const labelOf = (entry: Entry<CalendarRow>) =>
    entry.look === "locked" ? t.labels.locked : entry.state === "approved" || entry.state === "published" || entry.state === "planned" ? t.labels[entry.look] : pc.state[entry.state];
  const chipOf = (entry: Entry<CalendarRow>) => (entry.state === "writing" ? pc.state.writing : t.chips[entry.look]);
  const href = (entry: Entry<CalendarRow>) => (entry.articleId ? `/websites/${websiteId}/articles/${entry.articleId}` : null);
  const dateLabel = (date: Date | null) => {
    if (!date) return tCommon.notScheduled;
    const n = dayDiff(date, today);
    return n === 0 ? t.dayToday : n === 1 ? t.dayTomorrow : n === -1 ? t.dayYesterday : fmt(date, { weekday: "short", day: "numeric", month: "short" });
  };

  function openUpgrade(entry?: Entry<CalendarRow>) {
    if (!free) return;
    setDialog({
      open: true,
      topic: entry ? { title: entry.title, date: entry.date ? fmt(entry.date, { weekday: "long", day: "numeric", month: "long" }) : null } : null,
    });
  }

  function jump(date: Date, scroll = false) {
    setSelected(date);
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    if (!scroll) return;
    const first = byDay.get(dayKey(date))?.[0];
    if (!first) return;
    // After the render that selects it: the card is then in the list of its month.
    requestAnimationFrame(() => {
      const target = document.getElementById(`article-${first.id}`);
      if (!target) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (window.innerWidth <= 720 || desktopAgenda || mode === "paid" || target.getBoundingClientRect().bottom > window.innerHeight) {
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
      }
    });
  }

  function pressDay(date: Date) {
    const first = byDay.get(dayKey(date))?.[0];
    if (first?.look === "locked") openUpgrade(first);
    else jump(date, true);
  }

  /* ---- The app's actions ---- */

  function write(entry: Entry<CalendarRow>) {
    setBusyId(entry.id);
    startTransition(async () => {
      const result = await generateFromCalendarItem(websiteId, entry.id);
      setBusyId(null);
      if (!result.ok) {
        toast.error(localiseFreePlanMessage(result.error, locale));
        return;
      }
      toast.success(tCalendar.writingStarted);
      router.refresh();
    });
  }

  function publishNow(entry: Entry<CalendarRow>) {
    if (!entry.articleId) return;
    const articleId = entry.articleId;
    setBusyId(entry.id);
    startTransition(async () => {
      const result = await publishArticle(websiteId, articleId, "publish");
      setBusyId(null);
      if (!result.ok) {
        toast.error(pc.publishFailed, { description: result.error });
        return;
      }
      toast.success(result.data.queued ? pc.queuedToast : pc.publishedToast, {
        description: format(result.data.queued ? pc.queuedToastBody : pc.publishedToastBody, { title: entry.title }),
      });
      router.refresh();
    });
  }

  function saveEdit() {
    if (!editing) return;
    const { id, kind, value } = editing;
    setEditing(null);
    if (kind === "title" && !value.trim()) return;
    startTransition(async () => {
      const result = await updateCalendarItem(websiteId, id, kind === "title" ? { title: value.trim() } : { customInstructions: value });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (kind === "notes") toast.success(tCalendar.savedInstructions);
      router.refresh();
    });
  }

  function remove(entry: Entry<CalendarRow>) {
    setBusyId(entry.id);
    startTransition(async () => {
      const result = await deleteCalendarItem(websiteId, entry.id);
      setBusyId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(tCalendar.removedFromPlan);
      router.refresh();
    });
  }

  /* ---- Overview ---- */

  // Only the next free topic is written once the last article is live (or tomorrow); the one after it waits for that one in turn.
  const nextFree = all.find((entry) => entry.look === "planned" && !entry.started)?.id;
  const heldHintOf = (entry: Entry<CalendarRow>) =>
    free?.hold !== "waiting" && free?.hold !== "tomorrow" ? null : entry.id !== nextFree ? last.heldLater : free.hold === "waiting" ? t.heldWaiting : t.heldTomorrow;
  const writeBlocked = Boolean(free && free.hold);

  function overview() {
    const ready = step?.kind === "review";
    const title = ready ? (step.ready === 1 ? t.readyOne : format(t.readyMany, { count: step.ready })) : step ? t.plannedNext : t.upToDate;
    const sub = free
      ? free.hold === "waiting" && ready
        ? t.subWaiting
        : free.hold === "tomorrow"
          ? t.subTomorrow
          : free.hold === "used_up" && !ready
            ? free.team
              ? last.subTeamLast
              : t.subUsedUp
            : ready
              ? t.subReady
              : step
                ? free.hold === "waiting"
                  ? free.team
                    ? t.subTeam
                    : t.subWaiting
                  : t.subPlanned
                : t.subDone
      : ready
        ? t.subReady
        : step
          ? t.subPlanned
          : t.subDone;
    const target = step ? href(step.entry) : null;
    let action: ReactNode = null;
    if (ready && target) {
      action = (
        <Link href={target} className={cx("btn", "primary")}>
          {t.reviewPublish} <Icon name="arrow" className={cx("ico", "sm")} />
        </Link>
      );
    } else if (step?.kind === "write" && !step.entry.started && !writeBlocked) {
      action = (
        <button type="button" className={cx("btn", "primary")} disabled={pending} onClick={() => write(step.entry)}>
          {t.writeArticle} <Icon name="arrow" className={cx("ico", "sm")} />
        </button>
      );
    } else if (free?.hold === "used_up" && !ready) {
      action = (
        <button type="button" className={cx("btn", "primary")} aria-haspopup="dialog" onClick={() => openUpgrade()}>
          {t.unlockMore} <Icon name="arrow" className={cx("ico", "sm")} />
        </button>
      );
    }

    const segments = quotaSegments(all, free?.slots, free?.written);
    const used = segments.filter((segment) => segment !== "empty").length;
    return (
      <div className={cx("overview")}>
        <div className={cx("card", "action-card")}>
          <div className={cx("action-icon")}>
            <Icon name={ready ? "file" : "circlecheck"} className={cx("ico", "lg")} />
          </div>
          <div className={cx("action-copy")}>
            <h2>{title}</h2>
            <p>{sub}</p>
          </div>
          {action}
        </div>
        {free ? (
          <div className={cx("card", "quota")}>
            <div className={cx("quota-top")}>
              <div className={cx("quota-title")}>
                <Icon name="cal" className={cx("ico", "sm")} /> {t.quotaTitle}
              </div>
              <div className={cx("quota-num")}>
                <b>{`${used} / ${free.slots}`}</b>{" "}
                {t.allocated}
              </div>
            </div>
            <div className={cx("segments")} role="img" aria-label={format(t.quotaAria, { used, total: free.slots })}>
              {segments.map((segment, index) => (
                <span key={index} className={segment === "empty" ? undefined : cx(segment)} />
              ))}
            </div>
            <div className={cx("quota-bottom")}>
              <span>{format(t.quotaSummary, counts)}</span>
              <button type="button" className={cx("quota-link")} aria-haspopup="dialog" onClick={() => openUpgrade()}>
                {t.unlockMore} <Icon name="arrow" className={cx("ico", "sm")} />
              </button>
            </div>
          </div>
        ) : (
          <div className={cx("card", "paid-overview")}>
            <div className={cx("metric")}>
              <strong>{counts.published}</strong>
              <span>
                <i className={cx("dot", "green")} />
                {t.metricPublished}
              </span>
            </div>
            <div className={cx("metric")}>
              <strong>{counts.ready}</strong>
              <span>
                <i className={cx("dot", "orange")} />
                {t.metricReady}
              </span>
            </div>
            <div className={cx("metric")}>
              <strong>{counts.planned}</strong>
              <span>
                <i className={cx("dot")} />
                {t.metricPlanned}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ---- Calendar ---- */

  function calendarCard() {
    const days = monthDays(month);
    const legend: Look[] = ["published", "ready", "planned", ...(free ? (["locked"] as const) : [])];
    return (
      <section className={cx("card", "calendar")} aria-label={t.calendarAria}>
        <div className={cx("cal-head")}>
          <div>
            <div className={cx("cal-title")}>{fmt(month, { month: "long", year: "numeric" })}</div>
            <div className={cx("cal-sub")}>{t.calSub}</div>
          </div>
          <div className={cx("cal-controls")}>
            {filterSelect()}
            <button type="button" className={cx("btn", "icon-only")} aria-label={t.previousMonth} onClick={() => jump(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
              <Icon name="chevron-left" className={cx("ico", "sm")} />
            </button>
            <button type="button" className={cx("btn", "icon-only")} aria-label={t.nextMonth} onClick={() => jump(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
              <Icon name="chevron-right" className={cx("ico", "sm")} />
            </button>
            <button type="button" className={cx("btn")} onClick={() => jump(today)}>
              {t.today}
            </button>
          </div>
        </div>
        <div className={cx("weekdays")}>
          {weekdays.map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className={cx("days")}>
          {days.map((date) => {
            const other = date.getMonth() !== month.getMonth();
            const list = other ? [] : (byDay.get(dayKey(date)) ?? []);
            const first = list[0];
            const look = first?.look;
            const isToday = dayDiff(date, today) === 0;
            const isSelected = dayDiff(date, selected) === 0;
            return (
              <button
                key={dayKey(date)}
                type="button"
                data-date={dayKey(date)}
                className={cx("day", other && "other", look === "locked" && "locked-day", isToday && "today", isSelected && "selected")}
                aria-label={`${fmt(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${first ? `, ${labelOf(first)}: ${first.title}` : ""}`}
                aria-pressed={isSelected}
                onClick={() => pressDay(date)}
              >
                <div className={cx("day-top")}>
                  <span className={cx("date-number")}>{date.getDate()}</span>
                  {look === "locked" ? (
                    <span className={cx("day-lock")}>
                      <Icon name="lock" className={cx("ico", "sm")} />
                    </span>
                  ) : null}
                </div>
                {first && look ? (
                  <span className={cx("event", look)}>
                    <span className={cx("event-state")}>
                      <Icon name={GLYPH[look]} className={cx("ico")} />
                      {chipOf(first)}
                    </span>
                    <span className={cx("event-name")}>{look === "locked" ? t.slot : first.title}</span>
                  </span>
                ) : null}
                {list.length > 1 ? <span className={cx("event-more")}>{format(t.moreOnDay, { count: list.length - 1 })}</span> : null}
              </button>
            );
          })}
        </div>
        <div className={cx("legend")}>
          {legend.map((look) => (
            <span key={look} className={cx("legend-item")}>
              {look === "locked" ? <Icon name="lock" className={cx("ico", "sm")} /> : <i className={cx("legend-dot", look)} />}
              {t.labels[look]}
            </span>
          ))}
        </div>
      </section>
    );
  }

  function weekStrip() {
    const start = weekStart(selected);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    return (
      <div className={cx("week-strip")}>
        <div className={cx("week-strip-head")}>
          <b>
            {fmt(start, { day: "numeric", month: "short" })} – {fmt(end, { day: "numeric", month: "short" })}
          </b>
          <div className={cx("week-nav")}>
            <button type="button" className={cx("btn", "icon-only")} aria-label={t.previousWeek} onClick={() => jump(new Date(selected.getFullYear(), selected.getMonth(), selected.getDate() - 7))}>
              <Icon name="chevron-left" className={cx("ico", "sm")} />
            </button>
            <button type="button" className={cx("btn", "icon-only")} aria-label={t.nextWeek} onClick={() => jump(new Date(selected.getFullYear(), selected.getMonth(), selected.getDate() + 7))}>
              <Icon name="chevron-right" className={cx("ico", "sm")} />
            </button>
            <button type="button" className={cx("btn")} onClick={() => jump(today)}>
              {t.today}
            </button>
          </div>
        </div>
        <div className={cx("week-grid")}>
          {Array.from({ length: 7 }, (_, index) => {
            const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
            const first = byDay.get(dayKey(date))?.[0];
            const isSelected = dayDiff(date, selected) === 0;
            return (
              <button
                key={index}
                type="button"
                className={cx("week-day", isSelected && "selected")}
                aria-label={`${fmt(date, { weekday: "long", day: "numeric", month: "long" })}${first ? `, ${labelOf(first)}` : ""}`}
                aria-pressed={isSelected}
                onClick={() => pressDay(date)}
              >
                <span className={cx("wd")}>{fmt(date, { weekday: "short" })}</span>
                <strong>{date.getDate()}</strong>
                <span className={cx("mark", first?.look)}>{first?.look === "locked" ? <Icon name="lock" className={cx("ico")} /> : null}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ---- Publishing queue ---- */

  function moreMenu(entry: Entry<CalendarRow>) {
    const items: ReactNode[] = [];
    if (entry.state === "approved" && entry.articleId) {
      items.push(
        <DropdownMenuItem key="publish" onSelect={() => publishNow(entry)}>
          {pc.publishNow}
        </DropdownMenuItem>,
      );
    }
    if (entry.articleId && entry.state !== "published") {
      items.push(
        <DropdownMenuItem key="preview" asChild>
          <Link href={href(entry)!}>{pc.preview}</Link>
        </DropdownMenuItem>,
      );
    }
    if (!entry.started) {
      items.push(
        <DropdownMenuItem key="title" onSelect={() => setEditing({ id: entry.id, kind: "title", value: entry.item.title })}>
          {tCalendar.changeTopic}
        </DropdownMenuItem>,
        <DropdownMenuItem key="notes" onSelect={() => setEditing({ id: entry.id, kind: "notes", value: entry.item.customInstructions ?? "" })}>
          {tCalendar.addInstructions}
        </DropdownMenuItem>,
        <DropdownMenuItem key="remove" variant="destructive" onSelect={() => remove(entry)}>
          {tCalendar.removeFromPlan}
        </DropdownMenuItem>,
      );
    }
    if (items.length === 0) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={cx("btn", "subtle", "more-btn")} aria-label={t.moreActions} title={t.moreActions} disabled={pending && busyId === entry.id}>
            <MoreHorizontal className={cx("ico", "sm")} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">{items}</DropdownMenuContent>
      </DropdownMenu>
    );
  }

  function card(entry: Entry<CalendarRow>) {
    const look = entry.look;
    const locked = look === "locked";
    const isSelected = entry.day !== null && entry.day === dayKey(selected);
    const target = href(entry);
    const tile = entry.date ? (
      <div className={cx("date-tile")}>
        <b>{entry.date.getDate()}</b>
        <span>{fmt(entry.date, { month: "short" })}</span>
      </div>
    ) : (
      <div className={cx("date-tile")}>
        <b>–</b>
      </div>
    );
    const meta = (
      <div className={cx("article-meta")}>
        <span>{dateLabel(entry.date)}</span>
        <span className={cx("status", look)}>
          <Icon name={GLYPH[look]} className={cx("ico", "sm")} />
          {labelOf(entry)}
        </span>
      </div>
    );

    if (locked) {
      return (
        <button
          key={entry.id}
          type="button"
          id={`article-${entry.id}`}
          className={cx("article", "locked", isSelected && "selected")}
          aria-label={format(t.unlockAria, { title: entry.title })}
          aria-haspopup="dialog"
          onClick={() => openUpgrade(entry)}
        >
          {tile}
          <div className={cx("article-body")}>
            {meta}
            <h3 className={cx("article-title")}>{entry.title}</h3>
          </div>
          <span className={cx("locked-chevron")}>
            <Icon name="chevron-right" className={cx("ico", "sm")} />
          </span>
        </button>
      );
    }

    const busy = pending && busyId === entry.id;
    const heldHint = heldHintOf(entry);
    let action: ReactNode = null;
    let live: ReactNode = null;
    if (look === "published" && target) {
      action = (
        <Link href={target} className={cx("btn", "subtle")}>
          <Icon name="eye" className={cx("ico", "sm")} /> {t.viewArticle}
        </Link>
      );
      live = <PublishedLink url={liveUrls.get(entry.articleId ?? "")} copy={pc} />;
    } else if (look === "ready" && target) {
      action = (
        <Link href={target} className={cx("btn", "primary")}>
          {entry.state === "warning" ? pc.reviewIssue : entry.state === "scheduled" ? pc.viewSchedule : t.reviewPublish} <Icon name="arrow" className={cx("ico", "sm")} />
        </Link>
      );
    } else if (look === "planned" && !entry.started) {
      action = (
        <button
          type="button"
          className={cx("btn")}
          disabled={pending || writeBlocked}
          aria-disabled={writeBlocked || undefined}
          title={writeBlocked && heldHint ? heldHint : undefined}
          onClick={() => write(entry)}
        >
          <Icon name="pen" className={cx("ico", "sm")} /> {busy ? `${t.writeNow}…` : t.writeNow}
        </button>
      );
    }
    const menu = moreMenu(entry);

    return (
      <article key={entry.id} id={`article-${entry.id}`} className={cx("article", look, isSelected && "selected")} data-state={entry.state}>
        {tile}
        <div className={cx("article-body")}>
          {meta}
          {editing?.id === entry.id && editing.kind === "title" ? (
            <input
              autoFocus
              className={cx("edit-input")}
              aria-label={tCalendar.changeTopic}
              value={editing.value}
              onChange={(event) => setEditing({ ...editing, value: event.target.value })}
              onBlur={saveEdit}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveEdit();
                if (event.key === "Escape") setEditing(null);
              }}
            />
          ) : (
            <h3 className={cx("article-title")}>{target && look !== "planned" ? <Link href={target}>{entry.title}</Link> : entry.title}</h3>
          )}
          {editing?.id === entry.id && editing.kind === "notes" ? (
            <textarea
              autoFocus
              rows={3}
              className={cx("notes")}
              aria-label={tCalendar.addInstructions}
              placeholder={tCalendar.instructionsPlaceholder}
              value={editing.value}
              onChange={(event) => setEditing({ ...editing, value: event.target.value })}
              onBlur={saveEdit}
              onKeyDown={(event) => {
                if (event.key === "Escape") setEditing(null);
              }}
            />
          ) : null}
          {look === "planned" && !entry.started && writeBlocked && heldHint ? <p className={cx("article-hint")}>{heldHint}</p> : null}
          {entry.state === "writing" ? <p className={cx("article-hint")}>{tCommon.articleInProgress}</p> : null}
          {action || menu ? (
            <div className={cx("article-actions")}>
              {action}
              {live}
              {menu}
            </div>
          ) : null}
        </div>
      </article>
    );
  }

  function queue() {
    // Without the calendar there is no way to the next month: everything from this one on is in the list.
    const inMonth = entries.filter((entry) => entry.date && (calendarLocked ? entry.date >= month : entry.date.getMonth() === month.getMonth() && entry.date.getFullYear() === month.getFullYear()));
    const open = inMonth.filter((entry) => entry.look !== "locked");
    const locked = inMonth.filter((entry) => entry.look === "locked");
    const undated = entries.filter((entry) => !entry.date && entry.look !== "locked");
    const focus = locked.find((entry) => entry.day === dayKey(selected));
    let shown = expanded ? locked : locked.slice(0, 2);
    if (focus && !shown.includes(focus)) shown = [...shown.slice(0, 1), focus];
    const tagText = free ? format(t.tagFree, { count: free.slots }) : format(t.tagPaid, { count: inMonth.length });

    return (
      <section className={cx("card", "agenda")} aria-label={t.queueAria}>
        <div className={cx("agenda-head")}>
          <div>
            <h2>{t.queueTitle}</h2>
            <p>{free ? t.queueSubFree : t.queueSubPaid}</p>
          </div>
          <div className={cx("agenda-tools")}>
            {/* The plan's filter where the calendar, which carries it, is not shown: List view and the phone's Upcoming. */}
            {filterSelect("queue-filter")}
            {inMonth.length > 0 ? <span className={cx("agenda-tag")}>{tagText}</span> : null}
          </div>
        </div>
        <div className={cx("timeline")}>
          {inMonth.length === 0 && undated.length === 0 ? (
            <div className={cx("empty")}>
              <strong>{t.emptyTitle}</strong>
              {t.emptyBody}
              <div style={{ marginTop: 10 }}>
                <button type="button" className={cx("btn")} onClick={() => jump(today)}>
                  {t.backToday}
                </button>
              </div>
            </div>
          ) : null}
          {open.map(card)}
          {locked.length > 0 ? (
            <div className={cx("lock-section")}>
              <div className={cx("locked-label", "locked-heading")}>
                <div className={cx("locked-heading-copy")}>
                  <span>
                    <Icon name="lock" className={cx("ico", "sm")} /> {t.comingUp}
                  </span>
                  <small>{format(countForm(locale, lockedTotal, t), { count: lockedTotal })}</small>
                </div>
                <button type="button" className={cx("quiet-unlock")} aria-haspopup="dialog" onClick={() => openUpgrade()}>
                  {t.unlockMore} <Icon name="chevron-right" className={cx("ico", "sm")} />
                </button>
              </div>
              <div className={cx("locked-cards")}>{shown.map(card)}</div>
              {locked.length > 2 ? (
                <button type="button" className={cx("more")} onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
                  {expanded ? t.showFewer : format(t.seeAll, { count: locked.length })} <Icon name={expanded ? "chevron-down" : "chevron-right"} className={cx("ico", "sm")} />
                </button>
              ) : null}
            </div>
          ) : null}
          {undated.length > 0 ? (
            <>
              <p className={cx("undated-label")}>{tCommon.notScheduled}</p>
              {undated.map(card)}
            </>
          ) : null}
        </div>
      </section>
    );
  }

  /** The plan's state filter (all, ready to publish, planned, writing...), on the calendar and the queue alike. */
  function filterSelect(extra?: string) {
    return (
      <select className={cx("filter", extra)} aria-label={pc.filterLabel} value={filter} onChange={(event) => setFilter(event.target.value as CalendarFilter)}>
        {CALENDAR_FILTERS.map((value) => (
          <option key={value} value={value}>
            {value === "all" ? pc.all : pc.state[value]}
          </option>
        ))}
      </select>
    );
  }

  /* ---- List view: every article, then the Opportunities ---- */

  function listSections() {
    if (!articlesSection && !ideasSection) return null;
    return (
      <div className={cx("list-sections")}>
        {articlesSection ? (
          <section id={LIST_SECTION_IDS.articles} className={cx("card", "agenda", "list-section")} aria-labelledby={`${LIST_SECTION_IDS.articles}-title`}>
            <div className={cx("agenda-head")}>
              <div>
                <h2 id={`${LIST_SECTION_IDS.articles}-title`}>
                  {articlesSection.title} <span className={cx("count")}>({articlesSection.count})</span>
                </h2>
                <p>{articlesSection.help}</p>
              </div>
              {articlesSection.waiting > 0 ? (
                <span className={cx("agenda-tag", "tag-ready")} title={plural(pc.bannerTitle, articlesSection.waiting)}>
                  {`${articlesSection.waiting} ${pc.filterReady}`}
                </span>
              ) : null}
            </div>
            <div className={cx("panel-body")}>{articlesSection.body}</div>
          </section>
        ) : null}
        {ideasSection ? (
          <section id={LIST_SECTION_IDS.keywords} className={cx("card", "agenda", "list-section")} aria-labelledby={`${LIST_SECTION_IDS.keywords}-title`}>
            <div className={cx("agenda-head")}>
              <div>
                <h2 id={`${LIST_SECTION_IDS.keywords}-title`}>
                  {ideasSection.title} <span className={cx("count")}>({ideasSection.count})</span>
                </h2>
                <p>{ideasSection.help}</p>
              </div>
              <button type="button" className={cx("btn")} onClick={refresh.onClick} disabled={refresh.disabled} aria-busy={refresh.busy}>
                <Icon name="search" className={cx("ico", "sm")} />
                {refresh.label}
              </button>
            </div>
            <div className={cx("panel-body")}>{ideasSection.body}</div>
          </section>
        ) : null}
      </div>
    );
  }

  /* ---- The page ---- */

  const tabButton = (key: string, label: ReactNode, active: boolean, onClick: () => void, extra?: string) => (
    <button key={key} type="button" className={cx("tab", active && "active", extra)} aria-pressed={active} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <div className={cx("root", mode === "paid" && "paid-mode", desktopAgenda && "agenda-only", mobileMonth && "mobile-month")} data-mode={mode}>
      <div className={cx("page-head")}>
        <div>
          <div className={cx("eyebrow")}>{t.eyebrow}</div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
      </div>
      {overview()}
      <div className={cx("tabs-row")}>
        <div className={cx("tabs")} role="group" aria-label={t.viewsLabel}>
          {calendarLocked ? (
            <Link href={calendarLocked.href} className={cx("tab")} aria-label={calendarLocked.label}>
              <Icon name="lock" className={cx("ico")} />
              {t.tabCalendar}
            </Link>
          ) : tabButton(
            "calendar",
            <>
              <Icon name="cal" className={cx("ico")} />
              {t.tabCalendar}
            </>,
            !desktopAgenda,
            () => setDesktopAgenda(false),
            "desktop-only",
          )}
          {tabButton(
            "list",
            <>
              <Icon name="list" className={cx("ico")} />
              {t.tabList}
            </>,
            desktopAgenda,
            () => setDesktopAgenda(true),
            "desktop-only",
          )}
          {tabButton(
            "upcoming",
            <>
              <Icon name="list" className={cx("ico")} />
              {t.tabUpcoming}
            </>,
            !mobileMonth,
            () => setMobileMonth(false),
            "mobile-only",
          )}
          {calendarLocked
            ? null
            : tabButton(
                "month",
                <>
                  <Icon name="cal" className={cx("ico")} />
                  {t.tabMonth}
                </>,
                mobileMonth,
                () => setMobileMonth(true),
                "mobile-only",
              )}
        </div>
        {research ? (
          <div className={cx("research")} title={t.research}>
            <Icon name="shield" className={cx("ico", "sm")} />
            <span>{t.research}</span>
          </div>
        ) : null}
      </div>

      {calendar.length > 0 ? (
        <>
          {calendarLocked ? null : weekStrip()}
          <div className={cx("workspace")}>
            {calendarLocked ? null : calendarCard()}
            {queue()}
          </div>
        </>
      ) : (
        planEmpty
      )}
      {listSections()}

      {free ? (
        <UnlockDialog
          open={dialog.open}
          onClose={() => setDialog({ open: false, topic: null })}
          copy={copy.dialog}
          websiteId={websiteId}
          slots={free.slots}
          topic={dialog.topic}
          lockedCount={lockedTotal}
          source={dialog.topic ? "content:locked-topic" : "content:unlock"}
          locale={locale}
        />
      ) : null}
    </div>
  );
}

