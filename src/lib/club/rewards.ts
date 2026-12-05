import "server-only";

import { and, eq, gte, isNotNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubActivityDays, clubProfiles, clubReferrals, clubRewardClaims } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { REWARD_MILESTONES, type MilestoneId, type RewardTask } from "./engage-config";
import { dayOf, milestoneStates, shiftDay, streakStats, type MilestoneState, type StreakStats } from "./engage-rules";
import { notify } from "./notifications";
import { canActAs } from "./ownership";
import { proState } from "./pro";
import { grantProfileBoost, grantProTrialDays } from "./pro-grants";
import { grantReward } from "./reward-grants";

/**
 * Network Rewards (design networkRewardsPanel): a qualifying activity on a
 * UTC day (a live post, a genuine upvote received, a helpful endorsement
 * received) makes the day count; consecutive days are the streak; streak
 * and referral milestones are claimed once each (club_reward_claims), and
 * what they grant is recorded and applied once through the monetisation
 * code (reward-grants.ts, pro-grants.ts).
 */

/** Records a qualifying activity (idempotent per task and source). */
export async function recordActivity(profileId: string, task: RewardTask, sourceKey: string, now: Date = new Date(), executor: Executor = db): Promise<void> {
  await executor.insert(clubActivityDays).values({ profileId, task, sourceKey, day: dayOf(now), createdAt: now }).onConflictDoNothing();
}

/** The UTC days with a qualifying activity, and today's tasks. Looks back far enough for any streak milestone. */
export async function activityFacts(profileId: string, now: Date = new Date(), executor: Executor = db): Promise<{ days: string[]; todayTasks: Set<RewardTask> }> {
  const since = shiftDay(dayOf(now), -400);
  const rows = await executor
    .selectDistinct({ day: clubActivityDays.day, task: clubActivityDays.task })
    .from(clubActivityDays)
    .where(and(eq(clubActivityDays.profileId, profileId), gte(clubActivityDays.day, since)));
  const today = dayOf(now);
  return {
    days: [...new Set(rows.map((row) => String(row.day)))],
    todayTasks: new Set(rows.filter((row) => String(row.day) === today).map((row) => row.task as RewardTask)),
  };
}

export async function validatedReferralCount(profileId: string, executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubReferrals)
    .where(and(eq(clubReferrals.referrerProfileId, profileId), isNotNull(clubReferrals.validatedAt)));
  return Number(row?.n ?? 0);
}

export type RewardsSummary = { streak: StreakStats; todayTasks: RewardTask[]; milestones: MilestoneState[]; referrals: number };

export async function rewardsSummary(profileId: string, now: Date = new Date(), executor: Executor = db): Promise<RewardsSummary> {
  const [facts, referrals, claims, pro] = await Promise.all([
    activityFacts(profileId, now, executor),
    validatedReferralCount(profileId, executor),
    executor.select({ milestone: clubRewardClaims.milestone }).from(clubRewardClaims).where(eq(clubRewardClaims.profileId, profileId)),
    // The Pro reward waits while the profile already has Pro (design: "Available when on Free").
    proState(profileId, executor, now).then((state) => state.pro),
  ]);
  const streak = streakStats(facts.days, now);
  return {
    streak,
    todayTasks: [...facts.todayTasks],
    milestones: milestoneStates({ bestStreak: streak.best, referrals, claimed: claims.map((row) => row.milestone), pro }),
    referrals,
  };
}

export type ClaimError = "no_profile" | "not_ready" | "claimed" | "no_workspace" | "blocked" | "unknown";

/**
 * Claims a milestone once: the claim row is the guard (unique per profile
 * and milestone), then the grant is recorded with an idempotency key, then
 * a "reward" notification. The Pro trial needs the profile's workspace.
 */
export async function claimMilestone(
  input: { userId: string; profileId: string; milestone: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; milestone: MilestoneId } | { ok: false; error: ClaimError }> {
  const milestone = REWARD_MILESTONES.find((m) => m.id === input.milestone);
  if (!milestone) return { ok: false, error: "unknown" };
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const now = input.now ?? new Date();
  const summary = await rewardsSummary(input.profileId, now, executor);
  const state = summary.milestones.find((m) => m.id === milestone.id)!;
  if (state.claimed) return { ok: false, error: "claimed" };
  if (!state.ready) return { ok: false, error: "not_ready" };
  if (state.blocked) return { ok: false, error: "blocked" };
  const [profile] = await executor.select({ organizationId: clubProfiles.organizationId }).from(clubProfiles).where(eq(clubProfiles.id, input.profileId)).limit(1);
  if (milestone.grant.kind === "pro_trial_days" && !profile?.organizationId) return { ok: false, error: "no_workspace" };
  const key = `club-milestone:${input.profileId}:${milestone.id}`;
  // The claim row is the once-only guard; only the request that inserted it grants.
  const claimed = await executor
    .insert(clubRewardClaims)
    .values({ profileId: input.profileId, milestone: milestone.id, claimedByUserId: input.userId, createdAt: now })
    .onConflictDoNothing()
    .returning({ id: clubRewardClaims.id });
  if (claimed.length === 0) return { ok: false, error: "claimed" };
  // The grants (reward-grants.ts: recorded, then applied once through the monetisation code) use their own connection and an idempotency key.
  if (milestone.grant.kind === "promo_credits") {
    await grantReward({ kind: "promo_credits", profileId: input.profileId, organizationId: profile?.organizationId ?? null, amount: milestone.grant.amount, reason: `network_${milestone.id}`, idempotencyKey: key });
  } else if (milestone.grant.kind === "pro_trial_days") {
    await grantProTrialDays({ organizationId: profile!.organizationId!, profileId: input.profileId, days: milestone.grant.amount, idempotencyKey: key });
  } else {
    await grantProfileBoost({ profileId: input.profileId, hours: milestone.grant.amount, idempotencyKey: key });
  }
  await notify({ profileId: input.profileId, kind: "reward", data: { milestone: milestone.id }, dedupeKey: `reward:${milestone.id}`, now }, executor);
  return { ok: true, milestone: milestone.id };
}
