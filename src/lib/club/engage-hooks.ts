import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubCommentUpvotes, clubPosts, clubPostUpvotes, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { profileComplete } from "./engage-rules";
import { notify } from "./notifications";
import { ownedProfiles, sameAccount } from "./ownership";
import { awardRp, revokeRp, revokeRpByPrefix } from "./reputation";
import { recordActivity } from "./rewards";
import { isProfileVerified } from "./verification";

/**
 * What the Network's existing actions trigger in the engagement wave
 * (docs/network.md, "Wave 2"): reputation, the day's streak activity and
 * notifications. The anti-abuse rules live here:
 *
 * - nothing inside one account: an upvote between two profiles of the same
 *   account (ownership.ts sameAccount) earns nothing and notifies nobody;
 * - only eligible members count: the voter must own a Network profile (a
 *   website added to RepGet), so a throwaway account cannot farm reputation;
 * - every award is keyed (vote:<post>:<voter>, helpful:<comment>:<voter>), so
 *   toggling an upvote off and on never counts twice, and capped per day
 *   (lib/club/engage-config.ts RP_AWARDS). The voter in the key is the
 *   account, not its profile: several profiles of one login upvote the same
 *   post several times, but reward and notify its author once.
 *
 * The callers wrap these in try/catch: the vote or post itself must never
 * fail because a reward could not be written.
 */

/** The profile a member's endorsement comes from: the one they voted as, else their first visible one; null when they have none. */
async function voterProfile(userId: string, votedAs: string | null | undefined, executor: Executor): Promise<string | null> {
  const owned = await ownedProfiles(userId, executor);
  if (votedAs && owned.some((profile) => profile.id === votedAs && profile.visibility === "visible")) return votedAs;
  return owned.find((profile) => profile.visibility === "visible")?.id ?? owned[0]?.id ?? null;
}

/** A live post was published: today counts ("Publish an approved post"), and the first one earns +20. */
export async function onPostPublished(input: { profileId: string; postId: string; now?: Date }, executor: Executor = db): Promise<void> {
  const now = input.now ?? new Date();
  await recordActivity(input.profileId, "contribution", `post:${input.postId}`, now, executor);
  await awardRp({ profileId: input.profileId, reason: "first_post", eventKey: "first_post", now }, executor);
}

/** Which profile voted, and whose votes a withdrawal took away (a profile several people run; left out: the member's own). */
type VoteFacts = { voterProfileId?: string | null; withdrawn?: string[] };

/** A member turned their upvote on a post on or off. */
export async function onPostUpvoteToggled(input: { voterUserId: string; postId: string; on: boolean; now?: Date } & VoteFacts, executor: Executor = db): Promise<"rewarded" | "capped" | "revoked" | "ignored"> {
  const [post] = await executor.select({ profileId: clubPosts.profileId }).from(clubPosts).where(eq(clubPosts.id, input.postId)).limit(1);
  if (!post) return "ignored";
  if (await sameAccount({ userId: input.voterUserId, profileId: input.voterProfileId }, post.profileId, executor)) return "ignored";
  const key = `vote:${input.postId}:${input.voterUserId}`;
  if (!input.on) {
    let revoked = false;
    for (const userId of new Set(input.withdrawn ?? [input.voterUserId])) {
      // Another profile of the same login still upvotes the post: what it earned stays (an automatic upvote earned nothing).
      const [left] = await executor.select({ id: clubPostUpvotes.id }).from(clubPostUpvotes).where(and(eq(clubPostUpvotes.postId, input.postId), eq(clubPostUpvotes.userId, userId), eq(clubPostUpvotes.automatic, false))).limit(1);
      if (!left && (await revokeRp(post.profileId, `vote:${input.postId}:${userId}`, executor))) revoked = true;
    }
    return revoked ? "revoked" : "ignored";
  }
  const source = await voterProfile(input.voterUserId, input.voterProfileId, executor);
  if (!source) return "ignored";
  const now = input.now ?? new Date();
  await recordActivity(post.profileId, "upvote", key, now, executor);
  const result = await awardRp({ profileId: post.profileId, reason: "post_upvote", eventKey: key, sourceProfileId: source, sourceUserId: input.voterUserId, now }, executor);
  await notify({ profileId: post.profileId, kind: "post_upvote", actorProfileId: source, postId: input.postId, dedupeKey: `post_upvote:${input.postId}:${input.voterUserId}`, now }, executor);
  return result.awarded ? "rewarded" : result.reason === "capped" ? "capped" : "ignored";
}

/** A member endorsed (upvoted) a comment as helpful, or withdrew it. The comment's own authors are refused earlier. */
export async function onCommentUpvoteToggled(
  input: { voterUserId: string; commentId: string; authorProfileId: string; on: boolean; now?: Date } & VoteFacts,
  executor: Executor = db,
): Promise<"rewarded" | "capped" | "revoked" | "ignored"> {
  if (await sameAccount({ userId: input.voterUserId, profileId: input.voterProfileId }, input.authorProfileId, executor)) return "ignored";
  const key = `helpful:${input.commentId}:${input.voterUserId}`;
  if (!input.on) {
    let revoked = false;
    for (const userId of new Set(input.withdrawn ?? [input.voterUserId])) {
      const [left] = await executor
        .select({ id: clubCommentUpvotes.id })
        .from(clubCommentUpvotes)
        .where(and(eq(clubCommentUpvotes.commentId, input.commentId), eq(clubCommentUpvotes.userId, userId)))
        .limit(1);
      if (!left && (await revokeRp(input.authorProfileId, `helpful:${input.commentId}:${userId}`, executor))) revoked = true;
    }
    return revoked ? "revoked" : "ignored";
  }
  const source = await voterProfile(input.voterUserId, input.voterProfileId, executor);
  if (!source) return "ignored";
  const now = input.now ?? new Date();
  await recordActivity(input.authorProfileId, "helpful", key, now, executor);
  const result = await awardRp({ profileId: input.authorProfileId, reason: "helpful", eventKey: key, sourceProfileId: source, sourceUserId: input.voterUserId, now }, executor);
  return result.awarded ? "rewarded" : result.reason === "capped" ? "capped" : "ignored";
}

/** An administrator removed a post: the upvote reputation it earned goes (design rpRemovePost). */
export async function onPostRemoved(postId: string, executor: Executor = db): Promise<number> {
  const [post] = await executor.select({ profileId: clubPosts.profileId }).from(clubPosts).where(eq(clubPosts.id, postId)).limit(1);
  if (!post) return 0;
  return revokeRpByPrefix(post.profileId, `vote:${postId}:`, executor);
}

/** The one-time profile awards a profile qualifies for now: a complete profile (+50), a verified domain (+100). */
export async function syncProfileMilestones(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<void> {
  const [profile] = await executor
    .select({
      businessName: clubProfiles.businessName,
      category: clubProfiles.category,
      country: clubProfiles.country,
      description: clubProfiles.description,
      about: clubProfiles.about,
    })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, profileId))
    .limit(1);
  if (!profile) return;
  if (profileComplete(profile)) await awardRp({ profileId, reason: "profile_complete", eventKey: "profile_complete", now }, executor);
  if (await isProfileVerified(profileId, executor)) await awardRp({ profileId, reason: "domain_verified", eventKey: "domain_verified", now }, executor);
}

/** A message arrived: one notification per sender and UTC day. */
export async function onMessageSent(input: { fromProfileId: string; toProfileId: string; now?: Date }, executor: Executor = db): Promise<void> {
  const now = input.now ?? new Date();
  await notify(
    { profileId: input.toProfileId, kind: "message", actorProfileId: input.fromProfileId, dedupeKey: `message:${input.fromProfileId}:${now.toISOString().slice(0, 10)}`, now },
    executor,
  );
}
