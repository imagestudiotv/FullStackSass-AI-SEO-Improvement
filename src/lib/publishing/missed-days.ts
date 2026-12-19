import { sql as raw } from "drizzle-orm";

import { autoRetryKey } from "@/lib/articles/pace";
import { db } from "@/lib/db";
import { DAY_MS, utcDayStart } from "@/lib/keywords/cadence";

/**
 * Topics whose day passed while nothing was written are moved forward, so the
 * calendar restarts from today instead of catching up.
 *
 * Client, 2026-11-20: "that should not happen. It should restart from the
 * unpause period." imagestudio.com's writing was paused on 2026-11-14 and
 * switched back on six days later. Every topic dated in the pause was still
 * "planned" and inside the scheduler's window (it takes anything dated up to
 * its horizon, overdue included), so each run - two a day - wrote another
 * batch of them until the backlog was gone: many articles, and many AI bills,
 * at once.
 *
 * Normally no topic is ever overdue: the scheduler writes two days ahead, so a
 * topic's article is started before its day comes. A planned topic with no
 * article whose day has passed therefore means writing stopped - generation
 * switched to manual, the plan's articles used up, an unpaid plan - and those
 * days are skipped rather than written all at once: every unstarted dated topic
 * moves by the same number of days, so the earliest lands on today and the
 * spacing between them (the plan's pace) is kept. Nothing is deleted; the
 * customer's topics are all still there, only later.
 *
 * Not moved: a topic with an article (queued, written or failed - its slot of
 * the allowance is spent, as replan.ts treats it), and an undated topic, which
 * the customer added by hand to be written when there is room.
 *
 * Days are UTC calendar days, as the rest of the scheduler counts them.
 */
export async function moveMissedTopicsForward(websiteId: string, now: Date = new Date()): Promise<{ days: number; moved: number }> {
  const today = now.toISOString().slice(0, 10);
  const result = await db.execute(raw`
    with unstarted as (
      select ci.id, ci.scheduled_for
      from calendar_items ci
      where ci.website_id = ${websiteId}
        and ci.status = 'planned'
        and ci.scheduled_for is not null
        and not exists (select 1 from articles a where a.calendar_item_id = ci.id)
    ),
    gap as (
      select (${today}::date - min(scheduled_for)::date) as days
      from unstarted
      having min(scheduled_for) < ${today}::date
    )
    update calendar_items ci
    set scheduled_for = ci.scheduled_for + make_interval(days => gap.days),
        updated_at = now()
    from gap, unstarted
    where ci.id = unstarted.id
    returning gap.days as days
  `);
  const moved = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { days: number }[];
  return { days: Number(moved[0]?.days ?? 0), moved: moved.length };
}

/**
 * Of the `days` just skipped (moveMissedTopicsForward), those on which an
 * article of this website failed, a failed one took the day's place to be
 * tried again, or the scheduler itself failed for it: days the customer lost
 * through RepGet, not through a pause or a used-up plan. Counted for
 * Admin only: nothing is caught up and nothing is given back (owner
 * decision). Days with no such trace are not called ours.
 */
export async function ownFailureDays(websiteId: string, days: number, now: Date = new Date()): Promise<number> {
  if (days <= 0) return 0;
  const today = utcDayStart(now);
  const from = new Date(today.getTime() - days * DAY_MS).toISOString();
  const until = today.toISOString();
  const result = await db.execute(raw`
    select count(distinct f.at::date)::int as n from (
      select a.created_at as at from articles a
      where a.website_id = ${websiteId} and a.status = 'failed' and a.body_html is null and a.translation_of is null
      union all
      select r.counted_at from spend_reservations r where r.key = ${autoRetryKey(websiteId)}
      union all
      select e.created_at from pipeline_events e
      where e.website_id = ${websiteId} and e.stage = 'planning' and e.code = 'website_run_failed'
    ) f
    where f.at >= ${from}::timestamp and f.at < ${until}::timestamp
  `);
  const [row] = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { n: number }[];
  return Math.min(days, Number(row?.n ?? 0));
}

/**
 * A website that was on Free and now pays, its free trial included (client,
 * 2026-11-26: "a trial client is getting 1 article per day and not one per
 * week"): its topics were laid out a week apart for Free (spaceTopics), and
 * the scheduler only writes a topic whose day has come, so the trial would
 * have gone on at Free's pace. Its unstarted topics are brought forward to one
 * a day from today, in order. Only ever earlier, never later: a topic already
 * on or before its daily slot keeps its date. Articles that were started, and
 * undated topics, are left alone. Idempotent; locked like spaceTopics.
 */
export async function bringTopicsToDailyPace(websiteId: string, now: Date = new Date()): Promise<{ moved: number }> {
  return db.transaction(async (tx) => {
    const result = await tx.execute(raw`
      select ci.id, to_char(ci.scheduled_for, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as at
      from calendar_items ci
      where ci.website_id = ${websiteId}
        and ci.status = 'planned'
        and ci.scheduled_for is not null
        and not exists (select 1 from articles a where a.calendar_item_id = ci.id)
      order by ci.scheduled_for, ci.created_at, ci.id
      for update of ci
    `);
    const topics = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { id: string; at: string }[];
    const today = utcDayStart(now).getTime();
    let moved = 0;
    for (const [index, topic] of topics.entries()) {
      const at = new Date(topic.at);
      const day = utcDayStart(at).getTime();
      const slot = today + index * DAY_MS;
      if (day <= slot) continue;
      // The topic keeps its time of day.
      const next = new Date(slot + (at.getTime() - day));
      await tx.execute(raw`update calendar_items set scheduled_for = ${next.toISOString()}::timestamp, updated_at = now() where id = ${topic.id}`);
      moved += 1;
    }
    return { moved };
  });
}

/**
 * A Free website's unstarted topics, spaced by its pace: one every
 * `spacingDays` days (FREE_DAYS_PER_ARTICLE), the first on or after
 * `firstDay` (lib/articles/pace.ts nextStartDay), so its calendar shows the
 * days its articles are really written (client, 2026-11-24: "one article per
 * week"). Calendars planned before that rule had a topic a day.
 *
 * Takes the place of moveMissedTopicsForward for Free: a topic whose day
 * passed moves to the next day the pace allows, and only a topic too close to
 * the one before it moves - one already far enough keeps its date. Moved
 * earlier only with `startNow`: a website still without an article, whose
 * first topic is due at once. Articles that were started, and undated topics, are left
 * alone, as above. Idempotent; locked, so two runs cannot interleave.
 *
 * Starter's topics go on the very days its month is spread over (`onDays`,
 * cadence.ts spreadDays), by the same rules.
 */
export async function spaceTopics(
  websiteId: string,
  spacingDays: number,
  firstDay: Date,
  now: Date = new Date(),
  options: { startNow?: boolean; onDays?: { days: Date[]; gapDays: number } } = {},
): Promise<{ moved: number }> {
  const listed = options.onDays?.days.map((day) => day.getTime()) ?? [];
  return db.transaction(async (tx) => {
    const result = await tx.execute(raw`
      select ci.id, to_char(ci.scheduled_for, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as at
      from calendar_items ci
      where ci.website_id = ${websiteId}
        and ci.status = 'planned'
        and ci.scheduled_for is not null
        and not exists (select 1 from articles a where a.calendar_item_id = ci.id)
      order by ci.scheduled_for, ci.created_at, ci.id
      for update of ci
    `);
    const topics = (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as { id: string; at: string }[];

    let earliest = Math.max(utcDayStart(firstDay).getTime(), utcDayStart(now).getTime());
    let moved = 0;
    for (const [index, topic] of topics.entries()) {
      const at = new Date(topic.at);
      const day = utcDayStart(at).getTime();
      const free = listed.find((at) => at >= earliest) ?? earliest;
      const slot = index === 0 && options.startNow ? free : Math.max(day, free);
      earliest = slot + (listed.some((at) => at > slot) ? options.onDays!.gapDays : spacingDays) * DAY_MS;
      if (slot === day) continue;
      // The topic keeps its time of day.
      const next = new Date(slot + (at.getTime() - day));
      await tx.execute(raw`update calendar_items set scheduled_for = ${next.toISOString()}::timestamp, updated_at = now() where id = ${topic.id}`);
      moved += 1;
    }
    return { moved };
  });
}
