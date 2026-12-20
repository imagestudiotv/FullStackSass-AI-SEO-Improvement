import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { articles, calendarItems, clusters, spendReservations, websites } from "@/lib/db/schema";
import type { PlannedArticle } from "@/lib/keywords/calendar";
import { nextStartDay, paceFor, upcomingDays } from "@/lib/articles/pace";
import { dailyCapFor } from "@/lib/publishing/daily-cap";
import { dayIndex, DAYS_PER_MONTH } from "@/lib/keywords/cadence";
import { researchSiteKey } from "@/lib/keywords/research-job";
import { normalizeTerm } from "@/lib/keywords/variants";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { FREE_FLOW_PLANNED_TOPICS } from "@/lib/plans/free-flow";
import { inFreeFlow } from "@/lib/plans/free-flow-server";
import { articleAllowanceRule, checkLimit, UNLIMITED } from "@/lib/usage";

/**
 * What a re-plan may replace, and how much it may add.
 *
 * Research re-plans the calendar every time it runs - on Refresh, and when the
 * customer adds keywords. It used to plan the FULL monthly allowance from
 * today whatever was already written, so a Grow site (30 a month) with 12
 * articles out by the 13th ended up with 42 on its calendar. The client's
 * rule: keep what is written, and plan only what is left of the month.
 *
 * Two halves, both here so the job and its tests share them:
 *  - articlesToPlan: the month's allowance minus what it has used, counted by
 *    the same checkLimit the scheduler enforces;
 *  - replaceUnstartedPlan: clears only the items no article has started, and
 *    only for a plan that has something to put in their place.
 */

type Executor = Pick<typeof db, "select" | "execute">;

/** Planned per run on a plan without an article limit: what research always used. */
const UNLIMITED_PLAN_SIZE = 12;

/**
 * An item no article has started: still "planned", and nothing written for it.
 *
 * The status alone is not enough. An item stays "planned" while its article is
 * queued or being written - generate-article marks it "generated" only at the
 * end - so a re-plan at that moment deleted the item under a running article,
 * which then fell off the calendar. Anything with an article attached is kept,
 * whatever state the article is in: its slot of the allowance is spent.
 */
const unstarted = sql`(${calendarItems.status} = 'planned' and not exists (
  select 1 from ${articles} where ${articles.calendarItemId} = ${calendarItems.id}
))`;

/** An unstarted item the customer wrote instructions for: their work, kept by every re-plan. */
const instructed = sql`coalesce(trim(${calendarItems.customInstructions}), '') <> ''`;

/** One change of a website's calendar at a time: a re-plan and the Free flow's extension count and write under it. */
export async function lockPlan(tx: Pick<typeof db, "execute">, websiteId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`calendar-plan:${websiteId}`}, 0))`);
}

/**
 * How many new articles a re-plan may put on the calendar, and at what rate.
 *
 * `count` is the allowance left in this monthly window. `used` comes from the
 * allowance ledger, so an article deleted this month still counts - exactly
 * as it does when the scheduler decides whether to write another.
 *
 * `perMonth` is the PLAN's allowance, not the remainder: the calendar spreads
 * at the plan's own rate (scheduleDates, lib/keywords/cadence.ts).
 */
export async function articlesToPlan(
  websiteId: string,
  executor: Executor = db,
): Promise<{
  count: number;
  perMonth: number;
  /** The month's allowance is all used: nothing new can be planned until it renews. */
  usedUp: boolean;
  limit: number | "unlimited";
  used: number;
}> {
  const allowance = await checkLimit(websiteId, "articles", executor);
  /*
    The Free 3-article flow (Admin switch, lib/plans/free-flow.ts): about
    thirty titles, of which the first three are the free articles and the
    rest show locked - one planning call, and no article is written for a
    locked one. Topics already started are kept by the re-plan and counted
    here, so the plan stays at thirty.
  */
  if (allowance.free && (await inFreeFlow(websiteId, executor))) {
    const [row] = await executor
      .select({ n: sql<number>`count(*)::int` })
      .from(calendarItems)
      .where(and(eq(calendarItems.websiteId, websiteId), sql`not ${unstarted}`));
    return {
      count: Math.max(FREE_FLOW_PLANNED_TOPICS - Number(row?.n ?? 0), 0),
      // One a day, as the flow writes them.
      perMonth: DAYS_PER_MONTH,
      usedUp: false,
      limit: allowance.limit === UNLIMITED ? "unlimited" : allowance.limit,
      used: allowance.used,
    };
  }
  if (allowance.limit === UNLIMITED) {
    return {
      count: UNLIMITED_PLAN_SIZE,
      // One a day, as before.
      perMonth: DAYS_PER_MONTH,
      usedUp: false,
      limit: "unlimited",
      used: allowance.used,
    };
  }

  const count = Math.max(allowance.limit - allowance.used, 0);
  return {
    count,
    // The plan's pace, also in the free trial (lib/usage-shared.ts monthlyLimit).
    perMonth: allowance.monthlyLimit ?? allowance.limit,
    // A site with no plan has a limit of 0; that is not "used up".
    usedUp: allowance.limit > 0 && count === 0,
    limit: allowance.limit,
    used: allowance.used,
  };
}

/**
 * How the planned topics are laid out (calendar.ts scheduleDates): the
 * website's pace, so the calendar shows the days its articles are written
 * (cadence.ts articlePace). Free's are a week apart, from the day after which
 * its last article allows another; Starter's are on the very days its month
 * is spread over.
 */
export async function planSchedule(
  websiteId: string,
  now: Date = new Date(),
): Promise<{ everyDays: number; notBefore: Date; firstDay: number; perDay: number | null; repeatKeywords?: boolean; onDays?: { days: Date[]; gapDays: number } }> {
  const pace = await paceFor(websiteId, now);
  const days = pace ? await upcomingDays(websiteId, pace, now) : null;
  const allowance = await articleAllowanceRule(websiteId);
  const window = allowance.ok ? allowance.rule.window : null;
  return {
    everyDays: pace?.days ?? 1,
    notBefore: pace ? await nextStartDay(websiteId, pace, now) : now,
    firstDay: window && "since" in window ? dayIndex(window.since, now) : 0,
    // The admin's articles-per-day limit: no day planned fuller than it is written.
    perDay: await dailyCapFor(websiteId),
    /*
      The Free 3-article flow plans about thirty titles from Free's ten search
      terms: a keyword may come back with a different angle (calendar.ts).
    */
    ...(pace?.free && (await inFreeFlow(websiteId)) ? { repeatKeywords: true } : {}),
    ...(days && pace?.spread ? { onDays: { days, gapDays: pace.spread.gapDays } } : {}),
  };
}

/**
 * Dates of the items a re-plan keeps, from today on: the days new topics
 * should not be doubled up on. Earlier ones cannot clash, so are not read.
 */
export async function keptDates(
  websiteId: string,
  from: Date = new Date(),
  executor: Executor = db,
): Promise<Date[]> {
  const startOfDay = new Date(from);
  startOfDay.setHours(0, 0, 0, 0);

  const rows = await executor
    .select({ scheduledFor: calendarItems.scheduledFor })
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.websiteId, websiteId),
        isNotNull(calendarItems.scheduledFor),
        gte(calendarItems.scheduledFor, startOfDay),
        sql`(not ${unstarted} or ${instructed})`,
      ),
    );
  return rows.flatMap((row) => (row.scheduledFor ? [row.scheduledFor] : []));
}

type NewItem = Omit<PlannedArticle, "scheduledFor"> & { /** From the plan-calendar step: dates arrive as strings once serialised. */ scheduledFor: Date | string };

/** What of a new plan can be put on the calendar: a title, a keyword and a real date, and nothing twice. */
function usableItems(planned: NewItem[]): NewItem[] {
  const seen = new Set<string>();
  return planned.filter((item) => {
    const key = `${normalizeTerm(item.targetKeyword ?? "")}|${normalizeTerm(item.title ?? "")}`;
    if (!item.title?.trim() || !item.targetKeyword?.trim() || Number.isNaN(new Date(item.scheduledFor).getTime()) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** When the research run that is going was started, or null: what the customer changed after it, the run has not seen. */
async function researchStartedAt(websiteId: string, executor: Executor): Promise<Date | null> {
  const [site] = await executor.select({ status: websites.status }).from(websites).where(eq(websites.id, websiteId)).limit(1);
  if (site?.status !== "researching") return null;
  const [run] = await executor
    .select({ at: spendReservations.createdAt })
    .from(spendReservations)
    .where(eq(spendReservations.key, researchSiteKey(websiteId)))
    .orderBy(desc(spendReservations.createdAt))
    .limit(1);
  return run?.at ?? null;
}

/** Why a re-plan left the unstarted items as they were. */
export type PlanKeptReason =
  /** The month's articles are all used: nothing new may be added. */
  | "month_used_up"
  /** The new plan was empty. */
  | "empty_replacement"
  /** Nothing in the new plan could be put on the calendar. */
  | "unusable_replacement"
  /** The customer's own topics take every place left. */
  | "customer_topics";

/**
 * Swaps the unstarted items for a new plan, in one transaction.
 *
 * NEVER A PLAN FOR NOTHING. The new plan is checked before a row is touched:
 * empty, unusable or with no place left, the calendar stays as it is and
 * `reason` says why. It used to be emptied first, so a run in which every
 * keyword was already covered took the customer's whole plan away. A plan
 * shorter than the old one does replace it: what it left out, it left out
 * for a reason.
 *
 * THE CUSTOMER'S OWN WORK STAYS, with its date, and takes its place of the
 * allowance: an item they wrote instructions for, and one they changed
 * while this research was running. A scheduler run that moves missed topics
 * stamps them all with one moment, and is not taken for the customer.
 *
 * The allowance is counted AGAIN under the lock: the scheduler may have
 * started an article since the plan was drawn up, and that item is now kept
 * and its slot used - so the plan is trimmed rather than going one over.
 *
 * WHY THE ITEMS ARE LOCKED FIRST. Creating an article locks its calendar item
 * (the foreign key), and a delete already under way does not see an article
 * committed while it waited, so it could remove that item anyway. Waiting for
 * the lock up front means the delete, a new statement, sees the article and
 * keeps the item; a scheduler arriving after it finds the item gone and
 * skips it.
 */
export async function replaceUnstartedPlan(
  websiteId: string,
  planned: NewItem[],
): Promise<{ saved: number; usedUp: boolean; reason?: PlanKeptReason }> {
  const result = await db.transaction(async (tx) => {
    await lockPlan(tx, websiteId);
    await tx
      .select({ id: calendarItems.id })
      .from(calendarItems)
      .where(
        and(
          eq(calendarItems.websiteId, websiteId),
          eq(calendarItems.status, "planned"),
        ),
      )
      .for("update");

    // A new statement, after the lock: it sees an article, and an edit, committed while this waited.
    const waiting = await tx
      .select({ id: calendarItems.id, keyword: calendarItems.targetKeyword, instructed: sql<boolean>`${instructed}`, createdAt: calendarItems.createdAt, updatedAt: calendarItems.updatedAt })
      .from(calendarItems)
      .where(and(eq(calendarItems.websiteId, websiteId), unstarted));
    const started = await researchStartedAt(websiteId, tx);
    const together = (at: Date) => waiting.filter((item) => item.updatedAt.getTime() === at.getTime()).length > 1;
    const own = waiting.filter((item) => item.instructed || (started !== null && item.createdAt < started && item.updatedAt > started && !together(item.updatedAt)));

    const { count, usedUp } = await articlesToPlan(websiteId, tx);
    const usable = usableItems(planned);
    // A topic the customer keeps is not planned beside itself: one of the new articles on its keyword goes.
    for (const item of own) {
      const at = usable.findIndex((entry) => normalizeTerm(entry.targetKeyword) === normalizeTerm(item.keyword ?? ""));
      if (at >= 0) usable.splice(at, 1);
    }
    const keep = usable.slice(0, Math.max(count - own.length, 0));
    if (keep.length === 0) {
      const reason: PlanKeptReason = usedUp ? "month_used_up" : planned.length === 0 ? "empty_replacement" : count > 0 && own.length > 0 ? "customer_topics" : "unusable_replacement";
      return { saved: 0, usedUp, reason, waiting: waiting.length };
    }

    const replaced = waiting.filter((item) => !own.includes(item)).map((item) => item.id);
    if (replaced.length > 0) await tx.delete(calendarItems).where(and(inArray(calendarItems.id, replaced), unstarted));

    const clusterRows = await tx
      .select({ id: clusters.id, name: clusters.name })
      .from(clusters)
      .where(eq(clusters.websiteId, websiteId));
    const byName = new Map(clusterRows.map((row) => [row.name, row.id]));

    await tx.insert(calendarItems).values(
      keep.map((article) => ({
        websiteId,
        clusterId: byName.get(article.clusterName) ?? null,
        title: article.title,
        targetKeyword: article.targetKeyword,
        intent: article.intent,
        scheduledFor: new Date(article.scheduledFor),
        status: "planned",
      })),
    );
    return { saved: keep.length, usedUp, waiting: 0 };
  });

  // A used-up month is expected. Otherwise the customer keeps an older plan, which nobody would notice.
  if (result.reason && result.reason !== "month_used_up") {
    await recordPipelineEvent({ stage: "planning", code: result.waiting > 0 ? "plan_kept" : "plan_empty", level: "warning", websiteId, detail: { reason: result.reason, planned: planned.length, kept: result.waiting } });
  }
  return { saved: result.saved, usedUp: result.usedUp, ...(result.reason ? { reason: result.reason } : {}) };
}
