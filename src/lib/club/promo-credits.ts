import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPromoLedger, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { PRO_MONTHLY_CREDITS, PROMO_GRANT_MAX } from "./pay-config";
import { proState } from "./pro";

/**
 * Promo credits (docs/network.md, "Promo credits"): the Network's own
 * wallet, one per profile, SEPARATE from the app's credits (credit_ledger,
 * lib/backlinks/credits.ts). They pay for promotions (a promotion's price
 * rounded up to whole credits) and come from packs (EUR 1 each), Network
 * Pro's monthly allowance and rewards (grantPromoCredits, called by the
 * engagement side: streaks, referrals, challenges).
 *
 * Same rules as the app's ledger (lib/credits/spend.ts):
 *  - the balance is the SUM of immutable club_promo_ledger rows;
 *  - every row carries an idempotency key (unique), so a replayed webhook
 *    or a retried reward adds nothing;
 *  - a spend runs inside the caller's transaction, takes the profile's
 *    transaction-scoped advisory lock, and checks the sum before writing,
 *    so concurrent spends can never take the balance below 0.
 */

export type PromoKind = "purchase" | "pro_allowance" | "reward" | "spend" | "refund" | "adjustment";

/** Serialises everything that takes promo credits from one profile. Needs a transaction. */
async function lockWallet(tx: Executor, profileId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`club-promo:${profileId}`}))`);
}

export async function promoBalance(profileId: string, executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ total: sql<number>`coalesce(sum(${clubPromoLedger.amount}), 0)::int` })
    .from(clubPromoLedger)
    .where(eq(clubPromoLedger.profileId, profileId));
  return Number(row?.total ?? 0);
}

/** The wallet's movements, newest first (the credits page). */
export async function promoHistory(profileId: string, limit = 30, executor: Executor = db) {
  return executor
    .select({ id: clubPromoLedger.id, amount: clubPromoLedger.amount, kind: clubPromoLedger.kind, reason: clubPromoLedger.reason, createdAt: clubPromoLedger.createdAt })
    .from(clubPromoLedger)
    .where(eq(clubPromoLedger.profileId, profileId))
    .orderBy(desc(clubPromoLedger.createdAt), desc(clubPromoLedger.id))
    .limit(limit);
}

/** A workspace's wallet: its first visible profile, else its oldest (the profile it acts as by default). */
export async function walletProfileOf(organizationId: string, executor: Executor = db): Promise<string | null> {
  const [row] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(eq(clubProfiles.organizationId, organizationId))
    .orderBy(sql`case when ${clubProfiles.visibility} = 'visible' then 0 else 1 end`, asc(clubProfiles.createdAt), asc(clubProfiles.id))
    .limit(1);
  return row?.id ?? null;
}

export type GrantInput = {
  /** The wallet: a profile, or a workspace (its first visible profile; walletProfileOf). */
  profileId?: string | null;
  organizationId?: string | null;
  /** Whole credits above 0, at most PROMO_GRANT_MAX. */
  amount: number;
  /** Shown in the wallet's history, e.g. "7-day streak". */
  reason: string;
  /** Stable id of this grant, e.g. "streak:<profileId>:2026-12-04": the same key never grants twice. */
  idempotencyKey: string;
  /** Default "reward". */
  kind?: Exclude<PromoKind, "spend">;
  purchaseId?: string | null;
  /** An administrator's email, for an adjustment. */
  createdBy?: string | null;
};

export type GrantResult =
  | { ok: true; profileId: string; granted: boolean; balance: number }
  | { ok: false; error: "no_profile" | "amount" | "key" };

/**
 * Adds promo credits to a wallet - THE function the engagement side calls
 * for rewards (docs/network.md). Idempotent on `idempotencyKey`: a second
 * call with the same key adds nothing and answers granted: false. Pass a
 * transaction as `executor` to commit the grant with what caused it.
 */
export async function grantPromoCredits(input: GrantInput, executor: Executor = db): Promise<GrantResult> {
  const amount = Number(input.amount);
  if (!Number.isInteger(amount) || amount <= 0 || amount > PROMO_GRANT_MAX) return { ok: false, error: "amount" };
  const key = String(input.idempotencyKey ?? "").trim();
  if (!key || key.length > 200) return { ok: false, error: "key" };
  let profileId = input.profileId ?? null;
  if (profileId) {
    const [row] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
    if (!row) profileId = null;
  } else if (input.organizationId) {
    profileId = await walletProfileOf(input.organizationId, executor);
  }
  if (!profileId) return { ok: false, error: "no_profile" };
  const rows = await executor
    .insert(clubPromoLedger)
    .values({
      profileId,
      amount,
      kind: input.kind ?? "reward",
      reason: String(input.reason ?? "").slice(0, 200) || null,
      idempotencyKey: key,
      purchaseId: input.purchaseId ?? null,
      createdBy: input.createdBy ?? null,
    })
    .onConflictDoNothing({ target: clubPromoLedger.idempotencyKey })
    .returning({ id: clubPromoLedger.id });
  return { ok: true, profileId, granted: rows.length > 0, balance: await promoBalance(profileId, executor) };
}

export type SpendResult = { ok: true; spent: boolean; balance: number } | { ok: false; price: number; balance: number };

/**
 * Takes `amount` promo credits from a profile INSIDE the caller's
 * transaction (it takes a transaction-scoped lock), so the spend commits
 * with what it pays for. The same key twice spends once (spent: false the
 * second time). Not enough credits: nothing is written.
 */
export async function spendPromoCredits(
  tx: Executor,
  input: { profileId: string; amount: number; idempotencyKey: string; reason: string; purchaseId?: string | null },
): Promise<SpendResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error(`A promo-credit spend must be a whole number above 0, not ${input.amount}`);
  await lockWallet(tx, input.profileId);
  const [already] = await tx.select({ id: clubPromoLedger.id }).from(clubPromoLedger).where(eq(clubPromoLedger.idempotencyKey, input.idempotencyKey)).limit(1);
  const balance = await promoBalance(input.profileId, tx);
  if (already) return { ok: true, spent: false, balance };
  if (input.amount > balance) return { ok: false, price: input.amount, balance };
  await tx.insert(clubPromoLedger).values({
    profileId: input.profileId,
    amount: -input.amount,
    kind: "spend",
    reason: input.reason.slice(0, 200),
    idempotencyKey: input.idempotencyKey,
    purchaseId: input.purchaseId ?? null,
  });
  return { ok: true, spent: true, balance: balance - input.amount };
}

/** "2026-12": the allowance's month. */
export function allowanceMonth(now: Date): string {
  return now.toISOString().slice(0, 7);
}

export function allowanceKey(profileId: string, now: Date): string {
  return `pro_allowance:${profileId}:${allowanceMonth(now)}`;
}

/**
 * Network Pro's monthly promo credits (PRO_MONTHLY_CREDITS): once per
 * profile per UTC calendar month while it is Pro. Called by the daily job
 * and when a Pro member opens the credits page; the key makes either one
 * the only one.
 */
export async function grantProAllowance(profileId: string, executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  if (PRO_MONTHLY_CREDITS <= 0) return false;
  const state = await proState(profileId, executor, now);
  if (!state.pro || state.source === "team") return false;
  const result = await grantPromoCredits(
    { profileId, amount: PRO_MONTHLY_CREDITS, kind: "pro_allowance", reason: `Business Pro credits, ${allowanceMonth(now)}`, idempotencyKey: allowanceKey(profileId, now) },
    executor,
  );
  return result.ok && result.granted;
}

/** Every allowance this month for these profiles (the daily job). Returns how many were granted now. */
export async function grantProAllowances(profileIds: string[], executor: Executor = db, now: Date = new Date()): Promise<number> {
  let granted = 0;
  for (const id of profileIds) if (await grantProAllowance(id, executor, now)) granted += 1;
  return granted;
}

/** Admin list: the latest grants (everything but spends). */
export async function recentPromoGrants(limit = 50, executor: Executor = db) {
  return executor
    .select({
      id: clubPromoLedger.id,
      amount: clubPromoLedger.amount,
      kind: clubPromoLedger.kind,
      reason: clubPromoLedger.reason,
      createdBy: clubPromoLedger.createdBy,
      createdAt: clubPromoLedger.createdAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubPromoLedger)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPromoLedger.profileId))
    .where(and(sql`${clubPromoLedger.amount} > 0`))
    .orderBy(desc(clubPromoLedger.createdAt))
    .limit(limit);
}
