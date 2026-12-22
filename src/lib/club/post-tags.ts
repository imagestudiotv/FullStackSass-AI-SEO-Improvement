import "server-only";

import { and, eq, inArray, isNull, notInArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubPostTags } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { mentionable } from "./mentions";
import { notify } from "./notifications";
import { canActAs, sameAccount } from "./ownership";
import { cleanTagIds } from "./tag-rules";

/**
 * The businesses tagged on a post (tag-rules.ts; table club_post_tags, migration 0137; docs/network.md, "Tagging
 * businesses on a post"). The author sets them when publishing and while the post can be edited; each newly
 * tagged business is told once (notification "tag"), never the author's own profiles. Only visible, listed
 * profiles can be tagged. A tagged business can take its own tag off; an edit does not put it back.
 */

/** Sets the post's tags to `profileIds` (the author's choice). Returns the ids now tagged. */
export async function setPostTags(
  input: { userId: string; postId: string; profileIds: unknown; now?: Date },
  executor: Executor = db,
): Promise<string[]> {
  const [post] = await executor.select({ profileId: clubPosts.profileId }).from(clubPosts).where(eq(clubPosts.id, input.postId)).limit(1);
  if (!post || !(await canActAs(input.userId, post.profileId, executor))) return [];
  const wanted = cleanTagIds(input.profileIds, post.profileId);
  const names = await mentionable(wanted, executor);
  const ids = wanted.filter((id) => names.has(id));
  // Tags the author took off go; tags a business took off itself stay (as removed).
  await executor
    .delete(clubPostTags)
    .where(and(eq(clubPostTags.postId, input.postId), isNull(clubPostTags.removedAt), ids.length ? notInArray(clubPostTags.profileId, ids) : undefined));
  if (ids.length === 0) return [];
  const now = input.now ?? new Date();
  const added = await executor
    .insert(clubPostTags)
    // A millisecond apart, so the head lists them in the order the author chose.
    .values(ids.map((profileId, index) => ({ postId: input.postId, profileId, taggedByProfileId: post.profileId, createdAt: new Date(now.getTime() + index) })))
    .onConflictDoNothing()
    .returning({ profileId: clubPostTags.profileId });
  for (const { profileId } of added) {
    if (await sameAccount({ userId: input.userId, profileId: post.profileId }, profileId, executor)) continue;
    await notify({ profileId, kind: "tag", actorProfileId: post.profileId, postId: input.postId, dedupeKey: `tag:${input.postId}`, now }, executor);
  }
  const live = await executor
    .select({ profileId: clubPostTags.profileId })
    .from(clubPostTags)
    .where(and(eq(clubPostTags.postId, input.postId), isNull(clubPostTags.removedAt), inArray(clubPostTags.profileId, ids)));
  return ids.filter((id) => live.some((row) => row.profileId === id));
}

/** A tagged business takes its tag off (as `profileId`, one the member may act as). */
export async function removeOwnTag(input: { userId: string; postId: string; profileId: string; now?: Date }, executor: Executor = db): Promise<boolean> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return false;
  const rows = await executor
    .update(clubPostTags)
    .set({ removedAt: input.now ?? new Date() })
    .where(and(eq(clubPostTags.postId, input.postId), eq(clubPostTags.profileId, input.profileId), isNull(clubPostTags.removedAt)))
    .returning({ id: clubPostTags.id });
  return rows.length > 0;
}

/** The tags of these posts that one of `profileIds` holds (who may take a tag off). */
export async function ownTags(postIds: string[], profileIds: string[], executor: Executor = db): Promise<Map<string, string>> {
  if (postIds.length === 0 || profileIds.length === 0) return new Map();
  const rows = await executor
    .select({ postId: clubPostTags.postId, profileId: clubPostTags.profileId })
    .from(clubPostTags)
    .where(and(inArray(clubPostTags.postId, postIds), inArray(clubPostTags.profileId, profileIds), isNull(clubPostTags.removedAt)));
  return new Map(rows.map((row) => [row.postId, row.profileId]));
}
