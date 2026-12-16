import "server-only";

import { and, asc, eq, isNotNull, isNull, sql, type SQL, type SQLWrapper } from "drizzle-orm";

import { customerTitleSql, liveOnSiteSql, nothingToShowSql, twoStepOffSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, calendarItems, creditSettings } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import {
  FREE_FLOW_MAX_ARTICLES,
  FREE_FLOW_SWITCH_KEY,
  freeFlowState,
  openTopicIds,
  rotateLocked,
  type FlowArticle,
  type FreeFlowState,
} from "@/lib/plans/free-flow";

/**
 * The Free 3-article flow's reads (lib/plans/free-flow.ts has the rules).
 *
 * Every function answers "not in the flow" (null / false) unless the Admin
 * switch is on AND the website is on Free now: trial and paid websites, and
 * everything while the switch is off, behave exactly as before.
 */

type Reader = Pick<Executor, "select">;

/** Since when the Admin switch is on, or null while it is off. The flow's reminders never count from before it (remindFrom). */
export async function freeFlowSince(executor: Reader = db): Promise<Date | null> {
  try {
    const [row] = await executor
      .select({ value: creditSettings.value, since: creditSettings.updatedAt })
      .from(creditSettings)
      .where(eq(creditSettings.key, FREE_FLOW_SWITCH_KEY))
      .limit(1);
    return row && row.value > 0 ? row.since : null;
  } catch (error) {
    // A read that fails leaves Free as it was: the old rules, never a stop.
    console.error("[free-flow] could not read the switch", error);
    return null;
  }
}

/** Whether the Admin switch "Free 3-article flow" is on (credit_settings, 1 = on). A missing row is off. */
export async function freeFlowEnabled(executor: Reader = db): Promise<boolean> {
  return (await freeFlowSince(executor)) !== null;
}

/** Whether this website follows the flow now: the switch is on and it is on Free. */
export async function inFreeFlow(websiteId: string, executor: Reader = db): Promise<boolean> {
  if (!(await freeFlowEnabled(executor))) return false;
  return isFreePlanWebsite(websiteId, executor);
}

/**
 * The website (its id in the query around it) has used its three free
 * articles for life: nothing is ever written for it again while it is on
 * Free. Written ones, the customer's own, and those deleted since (the same
 * count as readFreeFlow). Only meaningful while the switch is on.
 */
export function flowFinishedSql(websiteId: SQLWrapper): SQL<boolean> {
  return sql<boolean>`((select count(*) from articles ffa where ffa.website_id = ${websiteId} and ffa.body_html is not null and ffa.translation_of is null)
    + (select count(*) from spend_reservations ffr where ffr.key = 'articles:' || ${websiteId}::text and ffr.state = 'consumed' and ffr.subject_id is not null
        and not exists (select 1 from articles ffd where ffd.id::text = ffr.subject_id)) >= ${FREE_FLOW_MAX_ARTICLES})`;
}

/** A written article of the flow, with what the reminders need on top. */
export type FlowArticleRow = FlowArticle & {
  calendarItemId: string | null;
  /** Held for the RepGet team with nothing the customer may read yet: no reminder about it. */
  held: boolean;
};

const rowsOf = <T>(result: unknown): T[] => (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as T[];

/** The website's own written articles (no translations) as the flow reads them. */
export async function flowArticles(websiteId: string, executor: Reader = db): Promise<FlowArticleRow[]> {
  const rows = await executor
    .select({
      id: articles.id,
      title: customerTitleSql,
      createdAt: articles.createdAt,
      calendarItemId: articles.calendarItemId,
      live: liveOnSiteSql,
      /*
        When it was first seen live, else when RepGet delivered it (its
        publish log). Never updated_at: a later edit would move it to today
        and hold the next article a day. Neither known: null, which the flow
        reads as live before today.
      */
      // articles.id written out: drizzle drops the table name in a one-table select, and a bare "id" here would be pl.id.
      liveAt: sql<string | null>`to_char(coalesce(${articles.firstLiveAt}, case when ${articles.status} = 'published' then (select min(pl.created_at) from publish_logs pl where pl.article_id = articles.id and pl.status = 'published') end), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
      /*
        With the RepGet team, so nothing to publish yet: no text the customer
        may read (two-step flow), or - with the managed review alone, where
        the customer can open it - a review still pending, which refuses
        every publish press.
      */
      held: sql<boolean>`(${nothingToShowSql} or (${twoStepOffSql} and ${articles.reviewStatus} = 'pending'))`,
      reviewStatus: articles.reviewStatus,
      approvedAt: articles.reviewApprovedAt,
    })
    .from(articles)
    .where(and(eq(articles.websiteId, websiteId), isNotNull(articles.bodyHtml), isNull(articles.translationOf)))
    .orderBy(asc(articles.createdAt))
    .limit(50);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.createdAt,
    calendarItemId: row.calendarItemId,
    live: Boolean(row.live),
    liveAt: row.liveAt ? new Date(row.liveAt) : null,
    held: Boolean(row.held),
    // Approved by the team: ready from then. Nobody had to approve it: from the writing.
    readySince: row.reviewStatus === "approved" && row.approvedAt && row.approvedAt > row.createdAt ? row.approvedAt : row.createdAt,
  }));
}

/**
 * Written articles of this website deleted since: their allowance ledger row
 * was consumed and the article is gone. They still count towards the three.
 */
export async function deletedWrittenCount(websiteId: string, executor: Pick<Executor, "execute"> = db): Promise<number> {
  const result = await executor.execute(sql`
    select count(*)::int as n from spend_reservations dr
    where dr.key = ${`articles:${websiteId}`} and dr.state = 'consumed' and dr.subject_id is not null
      and not exists (select 1 from articles da where da.id::text = dr.subject_id)
  `);
  return Number(rowsOf<{ n: number }>(result)[0]?.n ?? 0);
}

export type FreeFlowSnapshot = {
  state: FreeFlowState;
  articles: FlowArticleRow[];
  /** When the switch was turned on: no reminder counts from before it. */
  startedAt: Date;
};

/**
 * Where this website is in the sequence, or null when it does not follow the
 * flow (the switch is off, or it is not on Free).
 */
export async function readFreeFlow(websiteId: string, now: Date = new Date(), executor: Executor = db): Promise<FreeFlowSnapshot | null> {
  const startedAt = await freeFlowSince(executor);
  if (!startedAt || !(await isFreePlanWebsite(websiteId, executor))) return null;
  const [rows, deleted, writing] = await Promise.all([
    flowArticles(websiteId, executor),
    deletedWrittenCount(websiteId, executor),
    inProgressCount(websiteId, now, executor),
  ]);
  return { state: freeFlowState(rows, deleted, now, writing), articles: rows, startedAt };
}

/** An article "queued" or "generating" for longer than this has no job behind it (scheduled-articles.ts DEAD_JOB_MS). */
const LIVE_JOB_MS = 6 * 60 * 60 * 1000;

/** The website's own articles being written now (no text yet, a job alive): each already takes a slot. */
export async function inProgressCount(websiteId: string, now: Date = new Date(), executor: Reader = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(articles)
    .where(
      and(
        eq(articles.websiteId, websiteId),
        isNull(articles.bodyHtml),
        isNull(articles.translationOf),
        sql`${articles.status} in ('queued', 'generating', 'preparing')`,
        sql`${articles.updatedAt} >= ${new Date(now.getTime() - LIVE_JOB_MS).toISOString()}::timestamp`,
      ),
    );
  return Number(row?.n ?? 0);
}

/**
 * The locked topic of the day: "Tomorrow's article: <title> - unlock to
 * publish". The planned topics past the free slots by date, one further each
 * day since the free articles ran out (`since`, lockedSince), so the bell and
 * the dashboard do not say the same thing every day.
 */
export async function nextLockedTopic(
  websiteId: string,
  written: number,
  since: Date | null = null,
  now: Date = new Date(),
  executor: Reader = db,
): Promise<{ id: string; title: string; scheduledFor: Date | null } | null> {
  const planned = await executor
    .select({ id: calendarItems.id, title: calendarItems.title, scheduledFor: calendarItems.scheduledFor })
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.websiteId, websiteId),
        eq(calendarItems.status, "planned"),
        sql`not exists (select 1 from ${articles} a where a.calendar_item_id = ${calendarItems.id})`,
      ),
    )
    .orderBy(sql`${calendarItems.scheduledFor} asc nulls last`, asc(calendarItems.createdAt))
    .limit(200);
  const open = openTopicIds(planned, written);
  return rotateLocked(planned.filter((topic) => !open.has(topic.id)), since, now)[0] ?? null;
}

/** How many planned topics are locked for this website (for the upgrade dialog's "N additional topics"). */
export async function lockedTopicCount(websiteId: string, written: number, executor: Reader = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(calendarItems)
    .where(
      and(
        eq(calendarItems.websiteId, websiteId),
        eq(calendarItems.status, "planned"),
        sql`not exists (select 1 from ${articles} a where a.calendar_item_id = ${calendarItems.id})`,
      ),
    );
  return Math.max(0, Number(row?.n ?? 0) - Math.max(0, FREE_FLOW_MAX_ARTICLES - written));
}
