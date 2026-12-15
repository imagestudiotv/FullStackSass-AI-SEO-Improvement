import "server-only";

import { inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { jobOutbox } from "@/lib/db/schema";
import { deliverJobs, enqueueJob } from "@/lib/jobs/outbox";

import type { TodaysSelection } from "./eligibility";
import { selectToday, todaysScanEvent } from "./run";

/**
 * Admin -> Website opportunities, "Run today's scans now": the daily job's
 * own selection (run.ts selectToday), queued when an administrator asks, and
 * what the daily job last did.
 */

/** Today's selection, split into scans to start and those Admin already queued today (the outbox remembers them). */
export async function planTodaysScans(now = new Date()): Promise<{ selection: TodaysSelection; toQueue: string[]; alreadyQueued: number }> {
  const selection = await selectToday(now);
  if (selection.websiteIds.length === 0) return { selection, toQueue: [], alreadyQueued: 0 };
  const idOf = (websiteId: string) => todaysScanEvent(websiteId, "admin", now).id;
  const rows = await db.select({ eventId: jobOutbox.eventId }).from(jobOutbox).where(inArray(jobOutbox.eventId, selection.websiteIds.map(idOf)));
  const queued = new Set(rows.map((row) => row.eventId));
  const toQueue = selection.websiteIds.filter((websiteId) => !queued.has(idOf(websiteId)));
  return { selection, toQueue, alreadyQueued: selection.websiteIds.length - toQueue.length };
}

/** Sent while the administrator waits; more than this go out with the job-outbox cron. */
const SEND_AT_ONCE = 50;

/** Queues scans an administrator asked for: recorded together, then sent. What is not sent now is sent by the job-outbox cron. */
export async function queueTodaysScans(websiteIds: string[], now = new Date()): Promise<{ sent: number; waiting: number }> {
  const events = websiteIds.map((websiteId) => todaysScanEvent(websiteId, "admin", now));
  await db.transaction(async (tx) => {
    for (const event of events) await enqueueJob(tx, event);
  });
  const { sent } = await deliverJobs(db, { only: events.map((event) => event.id), limit: SEND_AT_ONCE });
  return { sent: sent.length, waiting: events.length - sent.length };
}

/**
 * The last day the daily job looked at websites (UTC), from the runs it
 * left. A day it picked nobody leaves no run: that is in its own result.
 */
export async function lastAutomaticScan(): Promise<{ at: Date; websites: number; found: number; failed: number } | null> {
  const [row] = await db
    .select({
      at: sql<Date | null>`max(r.started_at)`,
      websites: sql<number>`count(*)::int`,
      found: sql<number>`(count(*) filter (where r.outcome = 'found'))::int`,
      failed: sql<number>`(count(*) filter (where r.status = 'failed'))::int`,
    })
    .from(sql`website_opportunity_runs r`)
    .where(sql`r.trigger = 'cron' and r.started_at >= (select date_trunc('day', max(l.started_at)) from website_opportunity_runs l where l.trigger = 'cron')`);
  if (!row?.at) return null;
  return { at: utcDate(row.at), websites: Number(row.websites), found: Number(row.found), failed: Number(row.failed) };
}

/** A timestamp read through raw SQL comes back as text without its zone: it is UTC. */
function utcDate(value: Date | string): Date {
  if (value instanceof Date) return value;
  return new Date(/(z|[+-]\d\d(:?\d\d)?)$/i.test(value) ? value : `${value.replace(" ", "T")}Z`);
}
