import "server-only";

import { grantReward } from "./reward-grants";

/**
 * The engagement wave's Pro and boost rewards (docs/network.md, "Rewards"),
 * applied through the monetisation code by reward-grants.ts: recorded in
 * club_reward_grants (one row per idempotency key), then applied once in a
 * transaction - Pro days as a "reward" Network Pro membership (fulfil.ts
 * grantRewardMembership: never renews), a boost as a sponsored Explore
 * promotion (promotions.ts startPromotion) of `hours`. Never throw; a grant
 * that could not be applied stays recorded for the daily job's retry.
 */

/** "7 days of Network Pro" for a workspace's profile (the earning profile when given), once per key; never auto-renews. Returns whether the grant was new. */
export async function grantProTrialDays(input: { organizationId: string; days: number; idempotencyKey: string; profileId?: string | null }): Promise<boolean> {
  return grantReward({
    kind: "pro_trial_days",
    profileId: input.profileId ?? null,
    organizationId: input.organizationId,
    amount: input.days,
    reason: "network_reward",
    idempotencyKey: input.idempotencyKey,
  });
}

/** A free profile boost (a sponsored placement, separate from organic ranking) for `hours`, once per key. Returns whether the grant was new. */
export async function grantProfileBoost(input: { profileId: string; hours: number; idempotencyKey: string }): Promise<boolean> {
  return grantReward({ kind: "profile_boost_hours", profileId: input.profileId, amount: input.hours, reason: "network_reward", idempotencyKey: input.idempotencyKey });
}
