import "server-only";

import { and, eq, gte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubNotifications, clubProfiles, clubProfileStats } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { weekKey } from "./shell-rules";

/**
 * "Your weekly visibility report" (design notification seed: "...recorded N
 * views and N website clicks this week", opening the analytics): once a
 * week, for every visible profile that had at least one profile view or
 * website click in the last 7 UTC days (club_profile_stats). One per profile
 * per week (the dedupe key names the week), so a rerun adds nothing.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH = 500;

export async function sendWeeklyReports(now: Date = new Date(), executor: Executor = db): Promise<number> {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const from = new Date(today - 6 * DAY_MS).toISOString().slice(0, 10);
  const rows = await executor
    .select({
      profileId: clubProfileStats.profileId,
      views: sql<number>`coalesce(sum(${clubProfileStats.views}), 0)::int`,
      clicks: sql<number>`coalesce(sum(${clubProfileStats.clicks}), 0)::int`,
    })
    .from(clubProfileStats)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileStats.profileId))
    .where(and(gte(clubProfileStats.day, from), eq(clubProfiles.visibility, "visible")))
    .groupBy(clubProfileStats.profileId);
  const active = rows.filter((row) => Number(row.views) + Number(row.clicks) > 0);
  const key = `weekly:${weekKey(now)}`;
  let sent = 0;
  for (let index = 0; index < active.length; index += BATCH) {
    const inserted = await executor
      .insert(clubNotifications)
      .values(
        active.slice(index, index + BATCH).map((row) => ({
          profileId: row.profileId,
          kind: "weekly_report",
          data: { views: Number(row.views), clicks: Number(row.clicks) },
          dedupeKey: key,
          createdAt: now,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: clubNotifications.id });
    sent += inserted.length;
  }
  return sent;
}
