import "server-only";

import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { customerTitleSql, nothingToShowSql } from "@/lib/articles/review";
import { db } from "@/lib/db";
import { articles, calendarItems, creditSettings } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import {
  FREE_FLOW_MAX_ARTICLES,
  FREE_FLOW_SWITCH_KEY,
  freeFlowState,
  openTopicIds,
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

/** Whether the Admin switch "Free 3-article flow" is on (credit_settings, 1 = on). A missing row is off. */
export async function freeFlowEnabled(executor: Reader = db): Promise<boolean> {
  try {
    const [row] = await executor
      .select({ value: creditSettings.value })
      .from(creditSettings)
      .where(eq(creditSettings.key, FREE_FLOW_SWITCH_KEY))
      .limit(1);
    return (row?.value ?? 0) > 0;
  } catch (error) {
    // A read that fails leaves Free as it was: the old rules, never a stop.
    console.error("[free-flow] could not read the switch", error);
    return false;
  }
}

/** Whether this website follows the flow now: the switch is on and it is on Free. */
export async function inFreeFlow(websiteId: string, executor: Reader = db): Promise<boolean> {
  if (!(await freeFlowEnabled(executor))) return false;
  return isFreePlanWebsite(websiteId, executor);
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
      live: sql<boolean>`(${articles.status} = 'published' or (${articles.publishedUrl} is not null and ${articles.firstLiveAt} is not null))`,
      /*
        When it was first seen live, else when RepGet delivered it (its
        publish log). Never updated_at: a later edit would move it to today
        and hold the next article a day. Neither known: null, which the flow
        reads as live before today.
      */
      // articles.id written out: drizzle drops the table name in a one-table select, and a bare "id" here would be pl.id.
      liveAt: sql<string | null>`to_char(coalesce(${articles.firstLiveAt}, case when ${articles.status} = 'published' then (select min(pl.created_at) from publish_logs pl where pl.article_id = articles.id and pl.status = 'published') end), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
      held: nothingToShowSql,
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
};

/**
 * Where this website is in the sequence, or null when it does not follow the
 * flow (the switch is off, or it is not on Free).
 */
export async function readFreeFlow(websiteId: string, now: Date = new Date(), executor: Executor = db): Promise<FreeFlowSnapshot | null> {
  if (!(await inFreeFlow(websiteId, executor))) return null;
  const [rows, deleted, writing] = await Promise.all([
    flowArticles(websiteId, executor),
    deletedWrittenCount(websiteId, executor),
    inProgressCount(websiteId, now, executor),
  ]);
  return { state: freeFlowState(rows, deleted, now, writing), articles: rows };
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
 * The next locked topic's title: "Tomorrow's article: <title> - unlock to
 * publish". The first planned topic past the free slots, by date.
 */
export async function nextLockedTopic(websiteId: string, written: number, executor: Reader = db): Promise<{ id: string; title: string; scheduledFor: Date | null } | null> {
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
    .orderBy(sql`${calendarItems.scheduledFor} asc nulls last`)
    .limit(FREE_FLOW_MAX_ARTICLES + 1);
  const open = openTopicIds(planned, written);
  return planned.find((topic) => !open.has(topic.id)) ?? null;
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
