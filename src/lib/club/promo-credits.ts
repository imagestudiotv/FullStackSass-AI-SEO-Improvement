// STUB: replaced by feat/network-monetisation
//
// The promo-credit wallet (a balance separate from the app's daily credits)
// belongs to the monetisation wave. Until it lands, this records the intent
// in the engagement wave's own ledger (club_reward_grants, applied_at null),
// so nothing earned is lost: the real implementation keeps this exact
// signature and can apply every unapplied "promo_credits" row once.
import "server-only";

import { db } from "@/lib/db";
import { clubRewardGrants } from "@/lib/db/schema";

export type GrantPromoCreditsInput = (
  | { profileId: string; organizationId?: string | null }
  | { organizationId: string; profileId?: string | null }
) & {
  amount: number;
  reason: string;
  /** The same key never grants twice. */
  idempotencyKey: string;
};

/** STUB: records the grant (never throws). Returns whether it was new. */
export async function grantPromoCredits(input: GrantPromoCreditsInput): Promise<boolean> {
  try {
    const rows = await db
      .insert(clubRewardGrants)
      .values({
        profileId: input.profileId ?? null,
        organizationId: input.organizationId ?? null,
        kind: "promo_credits",
        amount: Math.max(0, Math.floor(input.amount)),
        reason: input.reason,
        idempotencyKey: input.idempotencyKey,
      })
      .onConflictDoNothing()
      .returning({ id: clubRewardGrants.id });
    return rows.length > 0;
  } catch (error) {
    console.error("[club] promo credits could not be recorded", { key: input.idempotencyKey }, error);
    return false;
  }
}
