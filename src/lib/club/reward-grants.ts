import "server-only";

import { asc, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, clubPurchases, clubRewardGrants } from "@/lib/db/schema";
import type { Database } from "@/lib/db/types";

import { grantRewardMembership } from "./fulfil";
import { grantPromoCredits, walletProfileOf } from "./promo-credits";
import { startPromotion } from "./promotions";

/**
 * What an engagement reward grants (docs/network.md, "Rewards"), in two
 * steps that meet in club_reward_grants:
 *
 *  1. record - one row per idempotency key (unique), applied_at null. The
 *     reward's own guard (the milestone claim row, the referral's
 *     validated_at) decides it is earned; the row makes it durable, so a
 *     failure below is retried by the daily job instead of being lost.
 *  2. apply - in ONE transaction: lock the row (select ... for update), skip
 *     it when applied_at is set, write the real grant through the
 *     monetisation code (promo-credits.ts wallet, a reward Pro membership,
 *     a boost promotion), then set applied_at. A concurrent or repeated
 *     apply finds it applied and grants nothing; the wallet's own
 *     idempotency key (the same key) is a second guard for credits.
 *
 * Pro days and boosts are free "reward" purchases (club_purchases provider
 * "reward", 0 EUR, paid) so they show in Admin -> Growth Club like any
 * other order and the promotion/membership keep their purchase link.
 */

export type RewardKind = "promo_credits" | "pro_trial_days" | "profile_boost_hours";

export type RewardGrantInput = {
  kind: RewardKind;
  profileId?: string | null;
  organizationId?: string | null;
  /** Credits, days or hours. */
  amount: number;
  reason: string;
  /** The same key never grants twice. */
  idempotencyKey: string;
};

export type ApplyResult = { applied: boolean; reason?: "not_found" | "already" | "no_profile" | "amount" };

/** Records a grant (idempotent). Returns whether the row is new. */
export async function recordRewardGrant(input: RewardGrantInput, database: Database = db): Promise<{ id: string | null; created: boolean }> {
  const amount = Math.max(0, Math.floor(input.amount));
  const inserted = await database
    .insert(clubRewardGrants)
    .values({
      profileId: input.profileId ?? null,
      organizationId: input.organizationId ?? null,
      kind: input.kind,
      amount,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
    })
    .onConflictDoNothing({ target: clubRewardGrants.idempotencyKey })
    .returning({ id: clubRewardGrants.id });
  if (inserted[0]) return { id: inserted[0].id, created: true };
  const [existing] = await database.select({ id: clubRewardGrants.id }).from(clubRewardGrants).where(eq(clubRewardGrants.idempotencyKey, input.idempotencyKey)).limit(1);
  return { id: existing?.id ?? null, created: false };
}

/** Applies one recorded grant, once (see the module comment). */
export async function applyRewardGrant(grantId: string, database: Database = db, now: Date = new Date()): Promise<ApplyResult> {
  return database.transaction(async (tx) => {
    const [grant] = await tx.select().from(clubRewardGrants).where(eq(clubRewardGrants.id, grantId)).for("update");
    if (!grant) return { applied: false, reason: "not_found" };
    if (grant.appliedAt) return { applied: false, reason: "already" };
    if (grant.amount <= 0) return { applied: false, reason: "amount" };
    let profileId = grant.profileId;
    if (profileId) {
      const [row] = await tx.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
      if (!row) profileId = null;
    }
    if (!profileId && grant.organizationId) profileId = await walletProfileOf(grant.organizationId, tx);
    if (!profileId) return { applied: false, reason: "no_profile" };
    const [owner] = await tx.select({ organizationId: clubProfiles.organizationId }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
    const organizationId = grant.organizationId ?? owner?.organizationId ?? null;

    if (grant.kind === "promo_credits") {
      const result = await grantPromoCredits({ profileId, amount: grant.amount, reason: grant.reason, idempotencyKey: grant.idempotencyKey, kind: "reward" }, tx);
      if (!result.ok) return { applied: false, reason: result.error === "no_profile" ? "no_profile" : "amount" };
    } else {
      const product = grant.kind === "pro_trial_days" ? "pro_month" : "quick_boost";
      const [purchase] = await tx
        .insert(clubPurchases)
        .values({
          profileId,
          organizationId,
          product,
          provider: "reward",
          status: "paid",
          amountCents: 0,
          details: { rewardKey: grant.idempotencyKey },
          paidAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: clubPurchases.id });
      if (grant.kind === "pro_trial_days") {
        await grantRewardMembership(tx, { profileId, organizationId, purchaseId: purchase.id, days: grant.amount }, now);
      } else {
        await startPromotion(tx, { purchaseId: purchase.id, profileId, product: "quick_boost", days: grant.amount / 24 }, now);
      }
    }
    await tx.update(clubRewardGrants).set({ appliedAt: now, profileId }).where(eq(clubRewardGrants.id, grant.id));
    return { applied: true };
  });
}

/** Records and applies a reward. Never throws: a failure stays recorded and unapplied for the daily retry. Returns whether the grant was new. */
export async function grantReward(input: RewardGrantInput, database: Database = db): Promise<boolean> {
  let recorded: { id: string | null; created: boolean };
  try {
    recorded = await recordRewardGrant(input, database);
  } catch (error) {
    console.error(`[club] ${input.kind} reward could not be recorded`, { key: input.idempotencyKey }, error);
    return false;
  }
  if (recorded.id) {
    try {
      const result = await applyRewardGrant(recorded.id, database);
      if (!result.applied && result.reason !== "already") console.warn(`[club] ${input.kind} reward not applied yet (${result.reason})`, { key: input.idempotencyKey });
    } catch (error) {
      console.error(`[club] ${input.kind} reward could not be applied; the daily job retries`, { key: input.idempotencyKey }, error);
    }
  }
  return recorded.created;
}

/** The daily job: applies every recorded grant still unapplied (oldest first). Returns how many were applied now. */
export async function applyPendingRewardGrants(options: { limit?: number } = {}, database: Database = db, now: Date = new Date()): Promise<number> {
  const pending = await database
    .select({ id: clubRewardGrants.id })
    .from(clubRewardGrants)
    .where(isNull(clubRewardGrants.appliedAt))
    .orderBy(asc(clubRewardGrants.createdAt))
    .limit(options.limit ?? 500);
  let applied = 0;
  for (const row of pending) {
    try {
      if ((await applyRewardGrant(row.id, database, now)).applied) applied += 1;
    } catch (error) {
      console.error("[club] a pending reward grant could not be applied", { id: row.id }, error);
    }
  }
  return applied;
}
