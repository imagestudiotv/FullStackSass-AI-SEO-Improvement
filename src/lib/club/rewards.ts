import "server-only";

import { db } from "@/lib/db";
import { clubActivityDays } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import type { RewardTask } from "./engage-config";
import { dayOf } from "./engage-rules";

/**
 * The record of a profile's active days (a live post, a genuine upvote
 * received, a helpful endorsement received). Until 20 December 2026 its
 * streaks and milestones could be claimed as "Network Rewards"; the points
 * took their place (lib/points, docs/points.md) and nothing can be claimed
 * any more. What was claimed stays: club_reward_claims keeps the rows, and
 * the rewards themselves were given when they were claimed.
 */

/** Records a qualifying activity (idempotent per task and source). */
export async function recordActivity(profileId: string, task: RewardTask, sourceKey: string, now: Date = new Date(), executor: Executor = db): Promise<void> {
  await executor.insert(clubActivityDays).values({ profileId, task, sourceKey, day: dayOf(now), createdAt: now }).onConflictDoNothing();
}
