/**
 * THE FREE 3-ARTICLE FLOW (Daniel, 12 Dec 2026): "We create the first
 * article ... We check if they are publishing the article (also without CMS
 * connected ...). If they are not publishing we send them email and
 * notifications that the article is ready for publishing. If they are
 * publishing, we send a second article the second day, and also on the third
 * day, after that we stop ... a plan is required for unlocking. We need to
 * spend as little as possible when a user is not interested."
 *
 * Behind the Admin switch "Free 3-article flow" (Admin -> Free plan,
 * credit_settings FREE_FLOW_SWITCH_KEY, off by default). While it is off,
 * Free keeps the 2-waiting hold (free-publish-hold.ts) and the 7-day cadence
 * (lib/keywords/cadence.ts) exactly as before.
 *
 * With it on, for a website on Free (trial and paid plans are never touched):
 *  - article 1 is written as today (after the email is confirmed);
 *  - article n+1 (n = 1, 2) only once article n is LIVE and went live BEFORE
 *    today (UTC): the day after it was found live. Late publishing carries on
 *    the sequence - there is no expiry;
 *  - one written article not live yet holds everything (no second waiting);
 *  - FREE_FLOW_MAX_ARTICLES in the website's lifetime, deleted ones included
 *    (the allowance ledger keeps them), then nothing more is written;
 *  - the content plan holds about FREE_FLOW_PLANNED_TOPICS titles (one
 *    planning call, no article written for them): the first three are the
 *    free slots, the rest show locked.
 *
 * This file is PURE (no database): the decision is made from the website's
 * articles as plain rows, so it is tested without a database and the
 * calendar can read the same rules in the browser. free-flow-server.ts reads
 * the rows.
 */

/** Articles a Free website gets in its lifetime with the flow on. */
export const FREE_FLOW_MAX_ARTICLES = 3;

/** Topics planned for a Free website with the flow on: 3 free slots, the rest locked. */
export const FREE_FLOW_PLANNED_TOPICS = 30;

/** credit_settings key of the Admin switch (1 = on). A missing row is off. */
export const FREE_FLOW_SWITCH_KEY = "free_three_article_flow";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of the UTC calendar day. */
export function utcDay(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Whole UTC days from `since` to `now` (0 on the same day). */
export function utcDaysBetween(since: Date, now: Date): number {
  return Math.max(0, Math.round((utcDay(now).getTime() - utcDay(since).getTime()) / DAY_MS));
}

/** One of the website's own written articles (not a translation), as the flow reads it. */
export type FlowArticle = {
  id: string;
  title: string;
  createdAt: Date;
  /** Published by RepGet, or found live on the website (live check, pasted link). */
  live: boolean;
  /** When it was first seen live; null when live before that was recorded. */
  liveAt: Date | null;
  /**
   * Still with the RepGet team (managed review): written, but the customer
   * cannot read it yet, so there is nothing for them to publish. It holds the
   * next article like one being written, never like one waiting for them.
   */
  held?: boolean;
};

export type FreeFlowState =
  /** Nothing written yet: article 1 comes as today. */
  | { kind: "first"; written: 0 }
  /** The next article may be written now. */
  | { kind: "open"; written: number }
  /**
   * A written article is not live yet, or one is being written now: nothing
   * new until it is live. `article` is null while the only one waiting is
   * still being written, or is still with the RepGet team (managed review):
   * either way the customer has nothing to publish yet.
   */
  | { kind: "waiting"; written: number; article: FlowArticle | null; inProgress: number }
  /** The last article went live today: the next one is written tomorrow. */
  | { kind: "tomorrow"; written: number; article: FlowArticle }
  /** The free articles are all written: a plan unlocks more. */
  | { kind: "used_up"; written: number; last: FlowArticle | null; waiting: FlowArticle | null; /** Being written now: the free articles are not over until it is done (lockedSince). */ inProgress: number };

/** The kinds that stop a new article from being written. */
export const FLOW_HOLDS = ["waiting", "tomorrow", "used_up"] as const;
export type FlowHold = (typeof FLOW_HOLDS)[number];

export function isFlowHold(kind: FreeFlowState["kind"]): kind is FlowHold {
  return (FLOW_HOLDS as readonly string[]).includes(kind);
}

/**
 * Where a Free website is in the sequence.
 *
 * `articles` are its own written articles that still exist; `deleted` the
 * written articles deleted since (they still count towards the lifetime
 * three); `inProgress` the ones being written now. Order does not matter:
 * they are sorted by when they were written.
 */
export function freeFlowState(
  articles: readonly FlowArticle[],
  deleted: number,
  now: Date = new Date(),
  /** Articles being written right now: they take a slot already, so a fourth cannot start beside a third. */
  inProgress = 0,
): FreeFlowState {
  const sorted = [...articles].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const writing = Math.max(0, inProgress);
  const written = sorted.length + Math.max(0, deleted) + writing;
  // With the RepGet team: written (it counts above) but not the customer's to publish yet - it waits like one being written.
  const preparing = writing + sorted.filter((article) => article.held && !article.live).length;
  const waiting = sorted.find((article) => !article.live && !article.held) ?? null;
  const last = sorted.at(-1) ?? null;

  if (written >= FREE_FLOW_MAX_ARTICLES) return { kind: "used_up", written, last, waiting, inProgress: preparing };
  if (written === 0) return { kind: "first", written: 0 };
  // One being written (or with the team) waits like a written one: a second must not start beside it (across UTC midnight too).
  if (waiting || preparing > 0) return { kind: "waiting", written, article: waiting, inProgress: preparing };
  // Every written article is live: the newest decides when the next may come.
  const newest = sorted.reduce<FlowArticle | null>(
    (latest, article) => (!latest || (article.liveAt?.getTime() ?? 0) > (latest.liveAt?.getTime() ?? 0) ? article : latest),
    null,
  );
  if (newest?.liveAt && newest.liveAt.getTime() >= utcDay(now).getTime()) return { kind: "tomorrow", written, article: newest };
  return { kind: "open", written };
}

/* ------------------------------------------------------------------------ */
/* Reminders while an article waits (requirement 3)                          */
/* ------------------------------------------------------------------------ */

/** Days after an article is written on which its "ready to publish" reminders go: the email and the bell. */
export const WAITING_REMINDER_DAYS = [0, 1, 3, 7] as const;
export type WaitingStep = (typeof WAITING_REMINDER_DAYS)[number];

/**
 * The reminder step due for an article written at `writtenAt`: the latest
 * step whose day has come. Each step is sent once (deduplicated on the
 * article and the step), so a run that missed a day sends the latest one
 * only - never a pile of three. Null after the last step has passed by more
 * than a week (nothing more is said; the dashboard and the bell still show it).
 */
export function waitingStepDue(writtenAt: Date, now: Date = new Date()): WaitingStep | null {
  const days = utcDaysBetween(writtenAt, now);
  let due: WaitingStep | null = null;
  for (const step of WAITING_REMINDER_DAYS) if (days >= step) due = step;
  if (due === 7 && days > 14) return null;
  return due;
}

/* ------------------------------------------------------------------------ */
/* After the third article (requirement 4)                                   */
/* ------------------------------------------------------------------------ */

/** The unlock emails: every LOCKED_EMAIL_EVERY days for LOCKED_EMAIL_FAST_DAYS, then weekly, until LOCKED_EMAIL_STOP_DAYS. */
export const LOCKED_EMAIL_EVERY = 3;
export const LOCKED_EMAIL_FAST_DAYS = 14;
export const LOCKED_EMAIL_WEEKLY = 7;
/** After this many days nothing more is emailed (the bell and the dashboard still say it). */
export const LOCKED_EMAIL_STOP_DAYS = 84;

/**
 * The days (counted from when the free articles ran out) on which an unlock
 * email goes: 1, 4, 7, 10, 13 - every three days for two weeks - then 20,
 * 27, ... weekly, up to LOCKED_EMAIL_STOP_DAYS.
 */
export function lockedEmailDays(): number[] {
  const days: number[] = [];
  for (let day = 1; day <= LOCKED_EMAIL_FAST_DAYS; day += LOCKED_EMAIL_EVERY) days.push(day);
  for (let day = days.at(-1)! + LOCKED_EMAIL_WEEKLY; day <= LOCKED_EMAIL_STOP_DAYS; day += LOCKED_EMAIL_WEEKLY) days.push(day);
  return days;
}

/**
 * The unlock email due now, by its number (its dedupe key), or null: the
 * latest scheduled day that has come. One per number, so it is never more
 * often than the schedule, and a missed run sends one, not several.
 */
export function lockedEmailDue(since: Date, now: Date = new Date()): number | null {
  const days = utcDaysBetween(since, now);
  if (days > LOCKED_EMAIL_STOP_DAYS) return null;
  const schedule = lockedEmailDays();
  let due: number | null = null;
  schedule.forEach((day, index) => {
    if (days >= day) due = index + 1;
  });
  return due;
}

/**
 * When the free articles ran out, for the unlock reminders: the day the last
 * one went live, or - if it never did - a week after it was written, once its
 * own "ready to publish" reminders are over. Null while they are not used up.
 */
export function lockedSince(state: FreeFlowState): Date | null {
  if (state.kind !== "used_up" || !state.last) return null;
  // The third is still being written: the free articles are not over yet (no early unlock bell or email).
  if (state.inProgress > 0) return null;
  if (state.waiting) return new Date(state.waiting.createdAt.getTime() + 7 * DAY_MS);
  return state.last.liveAt ?? state.last.createdAt;
}

/* ------------------------------------------------------------------------ */
/* Faster live checks (requirement 2)                                        */
/* ------------------------------------------------------------------------ */

/** Every 3-hour run checks an article for this many days after it is written... */
export const FAST_CHECK_DAYS = 3;
/** ...then once a day up to this age. */
export const SLOW_CHECK_DAYS = 30;
/** The UTC hour of the one daily slow check (a run of the every-3-hours cron). */
export const SLOW_CHECK_HOUR = 9;

/**
 * Whether the run at `now` checks a waiting article written at `writtenAt`:
 * every run for its first FAST_CHECK_DAYS, then the one run a day at
 * SLOW_CHECK_HOUR UTC until SLOW_CHECK_DAYS. Stateless: decided from the
 * clock, so nothing has to be stored per check.
 */
export function liveCheckDue(writtenAt: Date, now: Date = new Date()): boolean {
  const ageMs = now.getTime() - writtenAt.getTime();
  if (ageMs < 0) return true;
  if (ageMs < FAST_CHECK_DAYS * DAY_MS) return true;
  if (ageMs > SLOW_CHECK_DAYS * DAY_MS) return false;
  return now.getUTCHours() >= SLOW_CHECK_HOUR && now.getUTCHours() < SLOW_CHECK_HOUR + 3;
}

/* ------------------------------------------------------------------------ */
/* The calendar's free slots (requirement 5 and 6)                           */
/* ------------------------------------------------------------------------ */

/**
 * Which planned topics are free and which are locked: the website keeps
 * FREE_FLOW_MAX_ARTICLES slots, of which `written` are already used by its
 * articles; the next unwritten topics by date fill the rest and every later
 * one is locked. Returns the ids of the open planned topics.
 */
export function openTopicIds(planned: readonly { id: string; scheduledFor: Date | string | null }[], written: number): Set<string> {
  const free = Math.max(0, FREE_FLOW_MAX_ARTICLES - written);
  const time = (value: Date | string | null) => (value ? new Date(value).getTime() : Number.POSITIVE_INFINITY);
  return new Set(
    [...planned]
      .sort((a, b) => time(a.scheduledFor) - time(b.scheduledFor))
      .slice(0, free)
      .map((topic) => topic.id),
  );
}
