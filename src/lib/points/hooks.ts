import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubComments, clubPosts } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { recordGesture, settleContribution, settleInvites, type GestureKind } from "./earn";
import { dayOf } from "./rules";

/**
 * What the Network's actions and jobs call (docs/points.md): never throws, so
 * points can never stop the follow, the post or the job that earned them.
 */
async function quietly(label: string, work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error) {
    console.error(`[points] ${label} not recorded`, error);
  }
}

export const onSupport = (input: { userId: string; actingProfileId?: string | null; kind: GestureKind; objectId: string; targetProfileId: string; on: boolean }) =>
  quietly("a follow or upvote", () => recordGesture(input));

export const onPostVote = (input: { userId: string; actingProfileId?: string | null; postId: string; on: boolean }) =>
  quietly("a post upvote", async () => {
    const [post] = await db.select({ profileId: clubPosts.profileId }).from(clubPosts).where(eq(clubPosts.id, input.postId)).limit(1);
    if (post) await recordGesture({ userId: input.userId, actingProfileId: input.actingProfileId, kind: "post", objectId: input.postId, targetProfileId: post.profileId, on: input.on });
  });

/** A post or comment of this account was published now. */
export const onContribution = (userId: string) => quietly("a contribution", () => settleContribution(userId, dayOf(new Date())));

/** A post or comment was deleted by its author, or removed or restored by an administrator: the day it was written on is worked out again. */
export const onContributionChanged = (kind: "post" | "comment", id: string, executor: Executor = db) =>
  quietly("a removed contribution", async () => {
    const table = kind === "post" ? clubPosts : clubComments;
    const [row] = await executor.select({ userId: table.userId, createdAt: table.createdAt }).from(table).where(eq(table.id, id)).limit(1);
    if (row?.userId) await settleContribution(row.userId, dayOf(row.createdAt), {}, executor);
  });

export const onReferralsChecked = () => quietly("invitations", () => settleInvites());
