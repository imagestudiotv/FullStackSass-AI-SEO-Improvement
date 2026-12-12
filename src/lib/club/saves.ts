import "server-only";

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubProfiles, clubProfileUpvotes, clubSaves } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { feedPostColumns, toFeedPost, type FeedPost } from "./feed";
import { listedProfileSql } from "./listing";

/**
 * Saved posts and profiles (/network/saved; design savedPage): a member's
 * private bookmarks, toggled from a post's or a profile's bookmark button.
 * Removed, deleted or hidden items simply stop being listed.
 */

export type SaveTarget = "post" | "profile";

export async function toggleSave(userId: string, targetType: SaveTarget, targetId: string, executor: Executor = db): Promise<{ ok: true; on: boolean } | { ok: false }> {
  const exists =
    targetType === "post"
      ? await executor.select({ id: clubPosts.id }).from(clubPosts).where(and(eq(clubPosts.id, targetId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt))).limit(1)
      : await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(and(eq(clubProfiles.id, targetId), eq(clubProfiles.visibility, "visible"))).limit(1);
  const mine = and(eq(clubSaves.userId, userId), eq(clubSaves.targetType, targetType), eq(clubSaves.targetId, targetId));
  const removed = await executor.delete(clubSaves).where(mine).returning({ id: clubSaves.id });
  if (removed.length > 0) return { ok: true, on: false };
  if (exists.length === 0) return { ok: false };
  await executor.insert(clubSaves).values({ userId, targetType, targetId }).onConflictDoNothing();
  return { ok: true, on: true };
}

/** Which of these the member saved. */
export async function savedIds(userId: string | null, targetType: SaveTarget, ids: string[], executor: Executor = db): Promise<Set<string>> {
  if (!userId || ids.length === 0) return new Set();
  const rows = await executor
    .select({ id: clubSaves.targetId })
    .from(clubSaves)
    .where(and(eq(clubSaves.userId, userId), eq(clubSaves.targetType, targetType), inArray(clubSaves.targetId, ids)));
  return new Set(rows.map((row) => row.id));
}


/** The member's saved live posts, newest save first. */
export async function listSavedPosts(userId: string, limit = 50, executor: Executor = db): Promise<FeedPost[]> {
  const rows = await executor
    .select(feedPostColumns)
    .from(clubSaves)
    .innerJoin(clubPosts, eq(clubPosts.id, clubSaves.targetId))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(
      and(eq(clubSaves.userId, userId), eq(clubSaves.targetType, "post"), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubProfiles.visibility, "visible")),
    )
    .orderBy(desc(clubSaves.createdAt))
    .limit(limit);
  return rows.map(toFeedPost);
}

export type SavedProfile = { id: string; handle: string; businessName: string; description: string | null; logoUrl: string | null; category: string | null; upvotes: number };

/** The member's saved visible profiles, newest save first. */
export async function listSavedProfiles(userId: string, limit = 50, executor: Executor = db): Promise<SavedProfile[]> {
  const rows = await executor
    .select({
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      description: clubProfiles.description,
      logoUrl: clubProfiles.logoUrl,
      category: clubProfiles.category,
      upvotes: sql<number>`(select count(*)::int from ${clubProfileUpvotes} v where v.profile_id = "club_profiles"."id")`,
    })
    .from(clubSaves)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubSaves.targetId))
    .where(and(eq(clubSaves.userId, userId), eq(clubSaves.targetType, "profile"), eq(clubProfiles.visibility, "visible"), listedProfileSql))
    .orderBy(desc(clubSaves.createdAt))
    .limit(limit);
  return rows.map((row) => ({ ...row, upvotes: Number(row.upvotes) }));
}
