// STUB: replaced by feat/network-monetisation
//
// Network Pro and paid promotions (profile boosts) belong to the
// monetisation wave. Until it lands, these record the intent in the
// engagement wave's own ledger (club_reward_grants, applied_at null): the
// real implementations keep these exact signatures and apply every
// unapplied "pro_trial_days" / "profile_boost_hours" row once. The
// "7 days of Network Pro" reward is one-time and never renews by itself.
import "server-only";

import { db } from "@/lib/db";
import { clubRewardGrants } from "@/lib/db/schema";

async function record(
  values: { profileId: string | null; organizationId: string | null; kind: "pro_trial_days" | "profile_boost_hours"; amount: number; reason: string; idempotencyKey: string },
): Promise<boolean> {
  try {
    const rows = await db.insert(clubRewardGrants).values(values).onConflictDoNothing().returning({ id: clubRewardGrants.id });
    return rows.length > 0;
  } catch (error) {
    console.error(`[club] ${values.kind} grant could not be recorded`, { key: values.idempotencyKey }, error);
    return false;
  }
}

/** STUB: "7 days of Network Pro" for a workspace, once per key; never auto-renews. Never throws. */
export async function grantProTrialDays(input: { organizationId: string; days: number; idempotencyKey: string }): Promise<boolean> {
  return record(
    { profileId: null, organizationId: input.organizationId, kind: "pro_trial_days", amount: Math.max(0, Math.floor(input.days)), reason: "network_reward", idempotencyKey: input.idempotencyKey },
  );
}

/** STUB: a free profile boost (a sponsored placement, separate from organic ranking), once per key. Never throws. */
export async function grantProfileBoost(input: { profileId: string; hours: number; idempotencyKey: string }): Promise<boolean> {
  return record(
    { profileId: input.profileId, organizationId: null, kind: "profile_boost_hours", amount: Math.max(0, Math.floor(input.hours)), reason: "network_reward", idempotencyKey: input.idempotencyKey },
  );
}
