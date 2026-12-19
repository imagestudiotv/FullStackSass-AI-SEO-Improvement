import "server-only";

import { createHmac } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubProfiles, impactPostShares } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Shares of Network posts (docs/impact.md, "Shares"): one when somebody
 * copies a post's link or opens a share channel, at most once per person,
 * post and UTC day. Counting began with this release; nothing was stored
 * before it. What happens after the link left (posted, sent, closed) is not
 * known, here or anywhere.
 */

/**
 * Who shared, as a keyed hash made with the post and the day in it: enough
 * to see "already counted", useless for anything else. The same person on
 * another post or day is another value. Null when the server has no secret:
 * then nothing is counted rather than something traceable stored.
 */
export function sharePerson(who: string, postId: string, day: string, key: string | null = process.env.BETTER_AUTH_SECRET || null): string | null {
  if (!key || !who) return null;
  return createHmac("sha256", key).update(`repget:impact-share:v1:${day}:${postId}:${who}`).digest("base64url").slice(0, 32);
}

/** Counts one share of a live post. False: not a live post, or this person's share of today is counted already. */
export async function recordPostShare(input: { postId: string; who: string; now?: Date }, executor: Executor = db): Promise<boolean> {
  const day = (input.now ?? new Date()).toISOString().slice(0, 10);
  const person = sharePerson(input.who, input.postId, day);
  if (!person) return false;
  const [post] = await executor
    .select({ id: clubPosts.id })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(eq(clubPosts.id, input.postId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!post) return false;
  const added = await executor.insert(impactPostShares).values({ postId: post.id, day, person }).onConflictDoNothing().returning({ id: impactPostShares.id });
  return added.length > 0;
}
