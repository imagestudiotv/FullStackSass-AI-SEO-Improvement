import "server-only";

import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubPostStats } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { utcDay } from "./upvotes";

/**
 * Post impressions (the post footer's Views, design postCard's eye count):
 * one count per post per UTC day each time a post is shown in a feed batch
 * or opened on its discussion page, bots and the post's own authors left
 * out by the caller. Counts, not people: no visitor is stored. The
 * analytics page (growth) reads profileImpressions.
 */

/** Adds one impression to each post for today (one statement; repeated ids count once). */
export async function recordPostImpressions(postIds: string[], executor: Executor = db, now: Date = new Date()): Promise<void> {
  const ids = [...new Set(postIds)].filter(Boolean);
  if (ids.length === 0) return;
  const day = utcDay(now);
  await executor
    .insert(clubPostStats)
    .values(ids.map((postId) => ({ postId, day, impressions: 1 })))
    .onConflictDoUpdate({ target: [clubPostStats.postId, clubPostStats.day], set: { impressions: sql`${clubPostStats.impressions} + 1` } });
}

/** Each post's impressions of all time (posts with none are absent). */
export async function postImpressions(postIds: string[], executor: Executor = db): Promise<Map<string, number>> {
  const ids = [...new Set(postIds)].filter(Boolean);
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  const rows = await executor
    .select({ postId: clubPostStats.postId, n: sql<number>`coalesce(sum(${clubPostStats.impressions}), 0)::int` })
    .from(clubPostStats)
    .where(inArray(clubPostStats.postId, ids))
    .groupBy(clubPostStats.postId);
  for (const row of rows) out.set(row.postId, Number(row.n));
  return out;
}

/** A profile's posts' impressions from `from` (null: all time) to `to`, by UTC day: posts its author deleted still count (they were seen), posts an administrator removed do not. */
export async function profileImpressions(profileId: string, from: Date | null, to: Date, executor: Executor = db): Promise<number> {
  const conditions = [eq(clubPosts.profileId, profileId), lte(clubPostStats.day, utcDay(to)), isNull(clubPosts.removedAt)];
  if (from) conditions.push(gte(clubPostStats.day, utcDay(from)));
  const [row] = await executor
    .select({ n: sql<number>`coalesce(sum(${clubPostStats.impressions}), 0)::int` })
    .from(clubPostStats)
    .innerJoin(clubPosts, eq(clubPosts.id, clubPostStats.postId))
    .where(and(...conditions));
  return Number(row?.n ?? 0);
}
