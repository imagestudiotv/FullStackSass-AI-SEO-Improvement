import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubProfiles, clubTopPosts } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { TOP_POSTS_MAX } from "./config";
import { listedProfileSql } from "./listing";
import { mentionsToPlain } from "./mention-rules";
import { isMissingClubSchema } from "./profiles";

/**
 * The top posts (18 Dec 2026 ticket): up to TOP_POSTS_MAX posts an
 * administrator chooses and orders in Admin -> Growth Club, to be shown
 * before the others. This is the choice only. Where it is shown is decided
 * by its readers: the Community Feed (components/network/feed-items.tsx,
 * config.ts TOP_POSTS_ON_FEED). A post that cannot be shown (deleted,
 * removed, its business hidden) is skipped by the reader and stays chosen,
 * so it comes back when it is shown again. Choosing gives no reputation.
 */

/** The chosen posts in their order; none before migration 0128 or on a failed read (the feed is then as without them). */
export async function topPostIds(executor: Executor = db): Promise<string[]> {
  try {
    const rows = await executor.select({ postId: clubTopPosts.postId }).from(clubTopPosts).orderBy(asc(clubTopPosts.position)).limit(TOP_POSTS_MAX);
    return rows.map((row) => row.postId);
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] the top posts could not be read", error);
    return [];
  }
}

/** Whether the feed may show a post now. */
const shown = sql<boolean>`(${clubPosts.removedAt} is null and ${clubPosts.deletedAt} is null and ${clubProfiles.visibility} = 'visible' and ${listedProfileSql})`;

const adminColumns = {
  id: clubPosts.id,
  title: clubPosts.title,
  body: clubPosts.body,
  kind: clubPosts.kind,
  createdAt: clubPosts.createdAt,
  handle: clubProfiles.handle,
  businessName: clubProfiles.businessName,
  shown,
};

/** A post as the administrator chooses it. `shown` false: chosen, but the feed skips it. */
export type TopPostRow = { id: string; text: string; kind: string; createdAt: string; handle: string; businessName: string; shown: boolean };

function toRow(row: { id: string; title: string | null; body: string; kind: string; createdAt: Date; handle: string; businessName: string; shown: boolean }): TopPostRow {
  const text = [row.title, row.body ? mentionsToPlain(row.body) : row.body].filter(Boolean).join(" - ").replace(/\s+/g, " ").trim();
  return { id: row.id, text: text.slice(0, 160), kind: row.kind, createdAt: row.createdAt.toISOString(), handle: row.handle, businessName: row.businessName, shown: row.shown === true };
}

/** Admin: the chosen posts in their order. */
export async function listTopPosts(executor: Executor = db): Promise<TopPostRow[]> {
  const rows = await executor
    .select(adminColumns)
    .from(clubTopPosts)
    .innerJoin(clubPosts, eq(clubPosts.id, clubTopPosts.postId))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .orderBy(asc(clubTopPosts.position));
  return rows.map(toRow);
}

/** Admin: the newest posts that can be shown, to choose from. */
export async function topPostCandidates(limit = 60, executor: Executor = db): Promise<TopPostRow[]> {
  const rows = await executor
    .select(adminColumns)
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubProfiles.visibility, "visible"), listedProfileSql))
    .orderBy(desc(clubPosts.createdAt))
    .limit(limit);
  return rows.map(toRow);
}

/** One post by its id, for an administrator who pastes its link; null when it cannot be shown. */
export async function topPostById(postId: string, executor: Executor = db): Promise<TopPostRow | null> {
  const [row] = await executor.select(adminColumns).from(clubPosts).innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId)).where(eq(clubPosts.id, postId)).limit(1);
  return row?.shown ? toRow(row) : null;
}

/**
 * Replaces the whole choice with these posts, in this order (none: no top
 * posts). A post listed twice counts once. A newly chosen post must be one
 * the feed can show; one already chosen may stay whatever happened to it.
 */
export async function saveTopPosts(postIds: string[], adminEmail: string, executor: Executor = db): Promise<{ ok: true; before: string[]; after: string[] } | { ok: false; error: "too_many" | "post" }> {
  const after = [...new Set(postIds)];
  if (after.length > TOP_POSTS_MAX) return { ok: false, error: "too_many" };
  return executor.transaction(async (tx) => {
    // Two administrators saving at once: one after the other.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('club_top_posts'))`);
    const before = (await tx.select({ postId: clubTopPosts.postId }).from(clubTopPosts).orderBy(asc(clubTopPosts.position))).map((row) => row.postId);
    const added = after.filter((id) => !before.includes(id));
    if (added.length) {
      const good = await tx.select({ id: clubPosts.id }).from(clubPosts).innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId)).where(and(inArray(clubPosts.id, added), shown));
      if (good.length !== added.length) return { ok: false as const, error: "post" as const };
    }
    await tx.delete(clubTopPosts);
    if (after.length) await tx.insert(clubTopPosts).values(after.map((postId, index) => ({ postId, position: index + 1, chosenBy: adminEmail })));
    return { ok: true as const, before, after };
  });
}
