import { and, eq, lt, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { agencyWorkspaces, articles, calendarItems, spendReservations, websites } from "@/lib/db/schema";
import { researchSiteKey, startResearchJob } from "@/lib/keywords/research-job";
import { RESEARCH_STALE_MS, researchInFlight } from "@/lib/keywords/research-state";
import { articleAllowanceRule } from "@/lib/usage";
import { awaitingAnswers } from "@/lib/quality/questions";

/**
 * The first content plan of a new website, started by itself.
 *
 * Keyword research - which builds the calendar every article is written
 * from - was started only by the last onboarding step ("Build my content
 * plan") or the Content page's button. A customer who stopped before that
 * step had a plan, a website and nothing to write: the first Free sign-up
 * (client, 2026-11-21: "I don't see any article generated") stopped at
 * Connect Google. And the growth plan now sends a paying customer straight
 * to the dashboard, past those steps.
 *
 * So a website that is analysed, has a plan (paid, trial or Free) and has
 * never been planned gets its first plan as soon as the last of those is
 * true: when the analysis finishes (analyze-website), when Free starts
 * (startFreePlanAction), and every few minutes for a new subscription
 * (first-content-plan, the safety net for everything else). Research wakes
 * the scheduler when it is done, so the first article follows within
 * minutes, exactly as after the onboarding step.
 *
 * UNTIL THERE IS A PLAN, AND NO LONGER. A website with a calendar, or an
 * article, has been planned. Until 2026-11-24 any research run counted, and any
 * keyword: one that failed after its first paid call, or ended with keywords
 * and nothing to write, left the website "already planned" for ever and its
 * customer without an article (three sign-ups on 21 November, one article).
 * So a run that brought no calendar is tried again, BOUNDED:
 *
 *  - FIRST_PLAN_ATTEMPTS runs that spent, whoever started them, then it is
 *    left to a person (lib/articles/first-article-status.ts says so);
 *  - waiting longer after each one (FIRST_PLAN_WAITS), including runs that
 *    failed before spending anything, so a provider outage is not knocked on
 *    every ten minutes;
 *  - never while a run is going, and not while Free's AI budget is used up
 *    (lib/billing/entitled.ts), where every run would only fail.
 *
 * Overlapping starts are one: startResearchJob marks the website researching
 * under its lock.
 *
 * Not for agency workspaces: their websites (the Partner Network's own) are
 * planned by hand, and a plan would set the scheduler writing for them.
 *
 * AFTER THAT A PERSON ACTS: the team is told once (first-plan-alert.ts) and
 * can press "Try again" (lib/admin/first-plan-retry.ts, options.byAdmin).
 */

/**
 * How long the sweep looks at a website, counted from the latest of: it was
 * added, its Free started, its subscription (or the present period) started.
 * Counted from the day it was added alone, a customer who chose a plan more
 * than two weeks later was never planned. One still without a plan after this
 * is reported to the team (first-plan-alert.ts).
 */
export const FIRST_PLAN_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/** Runs that spent something before the automatic start gives up. */
export const FIRST_PLAN_ATTEMPTS = 3;

/** How long to wait after the first, second, third... run that brought no plan; the last repeats. */
export const FIRST_PLAN_WAITS_MS = [30, 2 * 60, 6 * 60, 24 * 60].map((minutes) => minutes * 60 * 1000);

export type FirstPlanOutcome =
  /** A research run is queued: the first content plan is being built. */
  | "queued"
  /** The website is still being analysed (or gone). */
  | "not_ready"
  /** No plan: nothing may be researched yet. */
  | "not_entitled"
  /** An agency workspace's website: planned by hand. */
  | "agency"
  /** It has a calendar or an article already. */
  | "already_planned"
  /** A run brought no plan; the next one is due later. */
  | "waiting"
  /** FIRST_PLAN_ATTEMPTS runs brought no plan: it needs a person. */
  | "gave_up"
  /** Free's AI budget is used up for now. */
  | "paused"
  /** A run is going right now. */
  | "running"
  /** An hourly allowance is used up, or the automatic start was already taken: next sweep. */
  | "limited"
  /** Quality v2: the two short questions about the business are open, for a few hours at most (lib/quality/questions.ts). */
  | "awaiting_answers";

/** A website that is ready to be planned: analysed, or left "researching" by a run that never ended. */
export function plannable(now: Date) {
  return or(eq(websites.status, "ready"), and(eq(websites.status, "researching"), lt(websites.updatedAt, new Date(now.getTime() - RESEARCH_STALE_MS))));
}

/**
 * The moment FIRST_PLAN_WINDOW_MS counts from, for a query over websites.
 * (Written out, not ${websites.id}: drizzle drops the table's name in a
 * one-table select. greatest() leaves out what is null.)
 */
export const firstPlanSinceSql: SQL = sql`greatest(
  websites.created_at,
  (select fps.started_at from free_plan_accounts fps where fps.website_id = websites.id),
  (select max(gps.starts_at) from plan_grants gps where gps.website_id = websites.id and gps.stopped_at is null),
  (select max(greatest(sps.created_at, sps.current_period_start)) from subscriptions sps
    where sps.website_id = websites.id and sps.status in ('active', 'trialing', 'past_due'))
)`;

/** Websites the sweep looks at: added or subscribed recently, analysed, never planned, outside agency workspaces. */
export async function firstPlanCandidates(now: Date = new Date()): Promise<string[]> {
  const rows = await db
    .select({ id: websites.id })
    .from(websites)
    .where(
      and(
        plannable(now),
        sql`${firstPlanSinceSql} >= ${new Date(now.getTime() - FIRST_PLAN_WINDOW_MS).toISOString()}::timestamp`,
        sql`not exists (select 1 from ${calendarItems} where ${calendarItems.websiteId} = ${websites.id})`,
        sql`not exists (select 1 from ${articles} where ${articles.websiteId} = ${websites.id})`,
        sql`not exists (select 1 from ${agencyWorkspaces} where ${agencyWorkspaces.organizationId} = ${websites.organizationId})`,
      ),
    )
    .orderBy(websites.createdAt);
  return rows.map((row) => row.id);
}

/**
 * Starts the website's first content plan if it is due (see above). Safe to call any number of times.
 *
 * `byAdmin`: an administrator's "Try again" after the cause was corrected. ONE
 * more run, past the waits and FIRST_PLAN_ATTEMPTS; it counts like the others,
 * so the attempts are never reset and nothing goes on by itself after it. The
 * plan, Free's AI budget, a run already going and the hourly research limits
 * are checked all the same. A plan with nothing left to write does not stand
 * in its way; an article, or a topic still to write, does.
 */
export async function planFirstIfDue(websiteId: string, now: Date = new Date(), options: { byAdmin?: boolean } = {}): Promise<FirstPlanOutcome> {
  const [site] = await db
    .select({ id: websites.id, status: websites.status, updatedAt: websites.updatedAt, organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return "not_ready";
  if (researchInFlight(site, now)) return "running";
  if (site.status !== "ready" && site.status !== "researching") return "not_ready";

  const [agency] = await db
    .select({ id: agencyWorkspaces.organizationId })
    .from(agencyWorkspaces)
    .where(eq(agencyWorkspaces.organizationId, site.organizationId))
    .limit(1);
  if (agency) return "agency";

  const [planned] = await db
    .select({
      articles: sql<boolean>`exists (select 1 from ${articles} where ${articles.websiteId} = ${site.id})`,
      calendar: sql<boolean>`exists (select 1 from ${calendarItems} where ${calendarItems.websiteId} = ${site.id})`,
      written: sql<boolean>`exists (select 1 from articles pw where pw.website_id = ${site.id} and (pw.body_html is not null or pw.status in ('queued', 'generating')))`,
      openTopic: sql<boolean>`exists (select 1 from calendar_items po where po.website_id = ${site.id} and po.status = 'planned'
        and not exists (select 1 from articles pa where pa.calendar_item_id = po.id))`,
    })
    .from(websites)
    .where(eq(websites.id, site.id));
  if (planned && (options.byAdmin ? planned.written || planned.openTopic : planned.articles || planned.calendar)) return "already_planned";
  if (await awaitingAnswers(site.id, now)) return "awaiting_answers";

  // Paid, trial, Free: whoever may have articles may have their plan (the same check as the scheduler's).
  const allowance = await articleAllowanceRule(site.id);
  if (!allowance.ok) return "not_entitled";

  if (!options.byAdmin) {
    const runs = await researchRuns(site.id);
    if (runs.spent >= FIRST_PLAN_ATTEMPTS) return "gave_up";
    const next = nextFirstPlanTry(runs);
    if (next && now.getTime() < next.getTime()) return "waiting";
  }

  // Free pauses when its AI budget is used: the run would be refused at its first paid call.
  if (!(await isEntitledToSpend(site.id, { freeArticles: true })).ok) return "paused";

  return startResearchJob(site.id, allowance.organizationId, {
    refuseIfRunning: true,
    rules: options.byAdmin ? [] : [{ key: `research:first:${site.id}`, limit: FIRST_PLAN_ATTEMPTS, window: { since: new Date(0) } }],
    trigger: "first",
  });
}

/** When the next automatic try is due after these runs; null before the first. */
export function nextFirstPlanTry(runs: { total: number; last: Date | null }): Date | null {
  if (!runs.last) return null;
  return new Date(runs.last.getTime() + FIRST_PLAN_WAITS_MS[Math.min(runs.total, FIRST_PLAN_WAITS_MS.length) - 1]);
}

/**
 * The website's research runs, whoever started them: how many, how many spent
 * something, and when the last was reserved. A run reserved and never heard of
 * again counts as spent, as the ledger treats it (lib/billing/spend-quota.ts).
 */
export async function researchRuns(websiteId: string): Promise<{ total: number; spent: number; last: Date | null }> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      spent: sql<number>`(count(*) filter (where ${spendReservations.state} in ('reserved', 'consumed')))::int`,
      last: sql<string | null>`to_char(max(${spendReservations.createdAt}), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
    })
    .from(spendReservations)
    .where(eq(spendReservations.key, researchSiteKey(websiteId)));
  return { total: Number(row?.total ?? 0), spent: Number(row?.spent ?? 0), last: row?.last ? new Date(row.last) : null };
}
