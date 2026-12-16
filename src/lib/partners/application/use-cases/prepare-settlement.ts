import { canReceiveAutomaticPayout } from "../../domain/entities/partner";
import { isPayable, netPayable, projectedStatus } from "../../domain/entities/commission";
import { monthlyRunKey, planSettlement, type SettlementPlan } from "../../domain/policies/maturity";
import { payoutThreshold } from "../../domain/policies/program";
import { Money } from "../../domain/value-objects/money";
import type { AdminContext, SystemContext } from "../contracts/commands";
import { fail, ok, type Result } from "../contracts/results";
import type { Environment, PartnerRecord, SettlementRecord } from "../ports/repositories";
import type { PartnerRepositories } from "../ports/unit-of-work";
import type { PartnerDeps } from "./deps";
import { rebuildProjection, snapshotOf } from "./mature-commissions";
import { payPalPayoutAvailability } from "./paypal-payouts";

/**
 * The monthly payout run: which mature money each partner is paid.
 *
 * In ONE short transaction, holding the partner's row lock and then the
 * partner/currency balance row (the serialisation point every settlement
 * for that balance passes through): re-check the partner (active, no payout
 * hold), lock the unpaid commissions, compute the plan from the immutable
 * ledger (domain/policies/maturity.ts), reserve the exact allocations, and
 * record the job that executes it. A unique index allows one settlement per
 * partner, currency and run, and one whose transfer is not yet settled.
 *
 * Nothing here calls Stripe: execution (execute-transfer.ts) happens after
 * commit, and re-checks everything again before any money moves.
 */

export type SettlementOutcome =
  | { kind: "created"; settlementId: string; transferAmount: bigint; offset: bigint }
  | { kind: "carried_forward"; reason: string; payable: bigint }
  | { kind: "skipped"; reason: string };

export function settlementJobId(settlementId: string): string {
  return `partners/settlement:${settlementId}`;
}

/**
 * The plan for one partner and currency, from the immutable ledger. `threshold`
 * overrides the policy's minimum: credits are paid with none (partner-credits.ts,
 * the owner's choice "each commission after 30 days").
 */
export async function plan(
  repos: PartnerRepositories,
  deps: PartnerDeps,
  partnerId: string,
  environment: Environment,
  currency: string,
  options: { threshold?: Money } = {},
) {
  const now = deps.clock.now();
  const version = await repos.programs.versionAt(now);
  const candidates = await repos.commissions.lockPayableCandidates(partnerId, environment, currency);
  const ledger = await repos.commissions.ledgerSum(partnerId, environment, currency);
  const reserved = await repos.settlements.reservedInFlight(partnerId, environment, currency);
  const snapshots = candidates.map(snapshotOf);
  const notYetPayable = snapshots
    .filter((commission) => !isPayable(commission, now))
    .reduce((sum, commission) => sum.add(netPayable(commission)), Money.zero(currency));
  return {
    plan: planSettlement({
      currency,
      candidates: snapshots,
      liability: Money.of(ledger.liability, currency),
      notYetPayable,
      reservedInFlight: Money.of(reserved, currency),
      threshold: options.threshold ?? payoutThreshold(version.policy, currency),
      now,
    }),
    ledger,
  };
}

/** Read-only: what a run would pay right now. For the admin preview. */
export async function previewSettlement(deps: PartnerDeps, partnerId: string, currency: string): Promise<SettlementPlan | null> {
  const environment = deps.settings.environment();
  if (!environment) return null;
  return deps.uow.transaction(async (repos) => (await plan(repos, deps, partnerId, environment, currency)).plan);
}

type Destination =
  | { payoutMethod: "stripe"; stripeAccountId: string; paypalAccountId: null }
  | { payoutMethod: "paypal"; stripeAccountId: null; paypalAccountId: string; paypalPayoutMode: "automated" | "manual"; paypalReceiver: string };

/** Where this partner's money would go now, or why it cannot go. The run and the admin's preview ask the same question. */
export async function payoutDestination(deps: PartnerDeps, partner: PartnerRecord, environment: Environment): Promise<{ ok: true; value: Destination } | { ok: false; reason: string }> {
  const repos = deps.uow.repositories;
  if ((await repos.paypalPayouts.payoutMethodOf(partner.id)) === "paypal") {
    const availability = payPalPayoutAvailability(deps, partner);
    if (!availability.available) return { ok: false, reason: availability.reason };
    const paypal = await repos.paypalPayouts.findAccount(partner.id, environment);
    if (paypal?.status !== "verified") return { ok: false, reason: "paypal_not_verified" };
    return { ok: true, value: { payoutMethod: "paypal", stripeAccountId: null, paypalAccountId: paypal.id, paypalPayoutMode: availability.mode, paypalReceiver: paypal.receiver } };
  }
  const account = await repos.stripeAccounts.find(partner.id, environment);
  if (!account?.stripeAccountId || account.status !== "ready") return { ok: false, reason: "onboarding_incomplete" };
  return { ok: true, value: { payoutMethod: "stripe", stripeAccountId: account.stripeAccountId, paypalAccountId: null } };
}

/** A PayPal payout a person sends. What it was prepared as decides, never today's setting. */
export function sentByAPerson(settlement: Pick<SettlementRecord, "payoutMethod" | "paypalPayoutMode">): boolean {
  return settlement.payoutMethod === "paypal" && settlement.paypalPayoutMode !== "automated";
}

export async function prepareSettlement(
  deps: PartnerDeps,
  actor: SystemContext | AdminContext,
  input: { partnerId: string; currency: string; runKey: string },
): Promise<SettlementOutcome> {
  const environment = deps.settings.environment();
  if (!environment) return { kind: "skipped", reason: "stripe_not_configured" };
  // Partners are paid in credits (owner's decision 2026-11-07): no cash settlement while so (partner-credits.ts).
  if ((deps.settings.payoutForm?.() ?? "cash") === "credits") return { kind: "skipped", reason: "cash_payouts_off" };
  const repos = deps.uow.repositories;
  if (!(await repos.controls.isEnabled("partner_payouts"))) return { kind: "skipped", reason: "payouts_disabled" };
  if (!deps.settings.moneyMovementAllowed(environment)) return { kind: "skipped", reason: "money_movement_blocked" };
  /*
    Where the money goes: the partner's chosen method (paypal-payouts.ts). A
    PayPal partner needs PayPal payouts available to them and a VERIFIED
    PayPal address; a Stripe partner a ready connected account. The
    settlement records the destination, so a later change of method or
    address never redirects money already reserved.
  */
  const recipient = await repos.partners.findById(input.partnerId);
  if (!recipient) return { kind: "skipped", reason: "not_found" };
  const resolved = await payoutDestination(deps, recipient, environment);
  if (!resolved.ok) return { kind: "skipped", reason: resolved.reason };
  const destination = resolved.value;

  const outcome = await deps.uow.transaction(async (tx): Promise<SettlementOutcome> => {
    const partner = await tx.partners.lock(input.partnerId);
    if (!partner) return { kind: "skipped", reason: "not_found" };
    if (!canReceiveAutomaticPayout(partner)) return { kind: "skipped", reason: partner.status === "active" ? "payout_hold" : "partner_suspended" };
    const now = deps.clock.now();
    await tx.settlements.lockBalance(input.partnerId, environment, input.currency, now);
    const { plan: decided } = await plan(tx, deps, input.partnerId, environment, input.currency);
    if (decided.kind === "carry_forward") return { kind: "carried_forward", reason: decided.reason, payable: decided.payable.amount };

    const settlement = await tx.settlements.create({
      environment,
      partnerId: input.partnerId,
      currency: input.currency,
      runKey: input.runKey,
      grossAmount: decided.gross.amount,
      offsetAmount: decided.offset.amount,
      transferAmount: decided.transferAmount.amount,
      ...destination,
      transferGroup: `repget-partner-settlement-${deps.random.uuid()}`,
      createdBy: actor.kind === "admin" ? actor.email : `system:${actor.origin}`,
      items: decided.allocations.map((allocation) => ({ commissionId: allocation.commissionId, amount: allocation.amount.amount })),
      now,
    });
    if (!settlement) return { kind: "skipped", reason: "already_settled" };
    for (const allocation of decided.allocations) {
      await tx.commissions.updateCommission(allocation.commissionId, { status: "reserved" });
    }
    await tx.outbox.enqueue({ name: "partners/settlement.execute", id: settlementJobId(settlement.id), data: { settlementId: settlement.id } });
    if (actor.kind === "admin") {
      await tx.audit.record({
        actorEmail: actor.email,
        action: "partner.settlement_created",
        targetType: "partner_settlement",
        targetId: settlement.id,
        summary: `Prepared a payout of ${decided.transferAmount.toDecimalString()} ${input.currency.toUpperCase()} for ${partner.contactEmail}`,
        detail: { runKey: input.runKey, gross: decided.gross.amount.toString(), offset: decided.offset.amount.toString() },
      });
    }
    return { kind: "created", settlementId: settlement.id, transferAmount: decided.transferAmount.amount, offset: decided.offset.amount };
  });
  await rebuildProjection(deps, input.partnerId, environment, input.currency);
  return outcome;
}

/**
 * The monthly run (1st of the month, 00:00 UTC): every partner and currency
 * with a balance. Safe to repeat within the month - one settlement per run
 * key - and the job does, on the two days after (inngest/functions/partner-payouts.ts).
 */
export async function runMonthlySettlements(deps: PartnerDeps, actor: SystemContext | AdminContext = { kind: "system", origin: "monthly-run" }) {
  const environment = deps.settings.environment();
  if (!environment) return { runKey: null, results: [] as { partnerId: string; currency: string; outcome: SettlementOutcome }[] };
  const runKey = monthlyRunKey(deps.clock.now());
  const pairs = await deps.uow.repositories.commissions.balancesToConsider(environment);
  const results: { partnerId: string; currency: string; outcome: SettlementOutcome }[] = [];
  for (const pair of pairs) {
    // One partner's failure must not cost every partner after them their month: it is logged, and the run is repeated.
    let outcome: SettlementOutcome;
    try {
      outcome = await prepareSettlement(deps, actor, { partnerId: pair.partnerId, currency: pair.currency, runKey });
    } catch (error) {
      console.error(`[partners] the monthly run could not prepare ${pair.partnerId}'s ${pair.currency} payout`, error);
      outcome = { kind: "skipped", reason: "error" };
    }
    results.push({ ...pair, outcome });
  }
  return { runKey, results };
}

/**
 * Cancels a settlement that has NOT been submitted to Stripe, releasing its
 * reservations - from "reserved", or from "needs_review" when no transfer was
 * confirmed and no attempt may have reached Stripe. A transfer that was sent,
 * or whose outcome is unknown, is never cancelled this way: money may have
 * moved. A PayPal payout that paid and was then taken back by PayPal (the
 * ledger already owes it again) may be released too, so a later run can pay
 * the partner. Locks the commissions first, then the settlement (the order the
 * transfer submission uses).
 *
 * A PayPal payout prepared for a PERSON to send may have been sent without
 * RepGet knowing: only an administrator, who can look in PayPal, cancels it.
 */
export async function cancelSettlement(
  deps: PartnerDeps,
  actor: SystemContext | AdminContext,
  settlementId: string,
  reason: string,
): Promise<Result<null>> {
  const environment = deps.settings.environment();
  const result = await deps.uow.transaction(async (tx): Promise<Result<{ partnerId: string; currency: string }>> => {
    const items = await tx.settlements.items(settlementId, true);
    const commissions = [];
    for (const item of [...items].sort((a, b) => (a.commissionId < b.commissionId ? -1 : 1))) commissions.push(await tx.commissions.lockCommission(item.commissionId));
    const settlement = await tx.settlements.lock(settlementId);
    if (!settlement) return fail("not_found");
    if (settlement.state === "canceled") return ok({ partnerId: settlement.partnerId, currency: settlement.currency });
    if (actor.kind === "system" && sentByAPerson(settlement)) return fail("invalid", "manual_payout_may_be_sent");
    const paypal = await tx.paypalPayouts.attempts(settlementId);
    const takenBack = settlement.payoutMethod === "paypal" && paypal.some((attempt) => attempt.status === "reversed");
    const cancellable = settlement.state === "reserved" || (settlement.state === "needs_review" && (settlement.transferredAt === null || takenBack));
    if (!cancellable) return fail("invalid", `state_${settlement.state}`);
    const attempts = await tx.settlements.transferAttempts(settlementId);
    if (attempts.some((attempt) => !["retryable_failure", "failed"].includes(attempt.status))) return fail("invalid", "transfer_may_exist");
    // The same for a PayPal payout: one that may have moved money (or did) is never cancelled this way.
    if (paypal.some((attempt) => attempt.status !== "failed" && attempt.status !== "reversed")) return fail("invalid", "paypal_payout_may_exist");
    await tx.settlements.setState(settlementId, ["reserved", "needs_review"], "canceled", { canceledReason: reason.slice(0, 300) });
    await tx.settlements.deactivateItems(settlementId);
    for (const commission of commissions) {
      if (commission?.status === "reserved" || (takenBack && commission?.status === "paid" && commission.paidSettlementId === settlementId)) {
        // Back to what it is now: available, pending, held - or reversed if a refund took all of it meanwhile.
        await tx.commissions.updateCommission(commission.id, {
          status: projectedStatus({ ...snapshotOf(commission), status: "available" }, deps.clock.now()),
          ...(commission.status === "paid" ? { paidSettlementId: null } : {}),
        });
      }
    }
    if (actor.kind === "admin") {
      await tx.audit.record({
        actorEmail: actor.email,
        action: "partner.settlement_canceled",
        targetType: "partner_settlement",
        targetId: settlementId,
        summary: sentByAPerson(settlement) ? "Cancelled a MANUAL PayPal payout, having checked that it was not sent" : "Cancelled a partner payout before anything was sent",
        detail: { reason },
      });
    }
    return ok({ partnerId: settlement.partnerId, currency: settlement.currency });
  });
  if (!result.ok) return result;
  if (environment) await rebuildProjection(deps, result.value.partnerId, environment, result.value.currency);
  return ok(null);
}
