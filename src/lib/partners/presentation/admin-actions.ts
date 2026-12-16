"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/admin/guard";

import type { AdminContext } from "../application/contracts/commands";
import type { Result } from "../application/contracts/results";
import { adminSettlementDetail } from "../application/queries/admin-reports";
import { adjustPartnerBalance, approveCommission, holdCommission, rejectCommission } from "../application/use-cases/manage-commission";
import { createPartnerCoupon, deactivatePartnerCoupon } from "../application/use-cases/manage-coupon";
import { confirmAttribution, disqualifyAttribution, resolveReviewCase } from "../application/use-cases/manage-fraud-case";
import { startCashNotice } from "../application/use-cases/cash-notice";
import { setProgramControl } from "../application/use-cases/manage-program";
import { clearUnconfirmedAccount } from "../application/use-cases/manage-payout-account";
import { changePartnerCountry } from "../application/use-cases/partner-country";
import { prepareSettlementNow, reconcileNow, resumeSettlement, retrySettlement, runMonthlySettlementsNow } from "../application/use-cases/manage-settlement";
import { confirmManualPayPalPayout, recordManualPayPalPayout, voidManualPayPalPayout } from "../application/use-cases/paypal-payouts";
import { cancelSettlement } from "../application/use-cases/prepare-settlement";
import { retryFailedProviderEvents } from "../application/use-cases/process-provider-events";
import { requestTransferReversal } from "../application/use-cases/reconcile-settlement";
import {
  approveApplication,
  changeReferralCode,
  rejectApplication,
  setPartnerStatus,
  setPayoutHold,
} from "../application/use-cases/review-application";
import { InvalidAmountError, UnsupportedCurrencyError } from "../domain/errors";
import { Money } from "../domain/value-objects/money";
import { partnerDeps } from "../server";
import {
  amountTextSchema,
  controlKeySchema,
  couponFormSchema,
  currencySchema,
  idSchema,
  percentToBasisPoints,
  reasonSchema,
  utcDateFrom,
  type CouponForm,
} from "./validation";

/**
 * Administrator actions on the partner program. Every one calls
 * requireAdmin() itself (verified, allowlisted address - lib/admin/guard.ts),
 * requires a reason for anything that overrides, and is audited by the use
 * case in the same transaction as the change.
 */

export type AdminAnswer<T = null> = { ok: true; data: T } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  invalid: "That request is not valid.",
  not_found: "Not found. It may have been removed.",
  conflict: "This was changed by someone else. Reload and try again.",
  disabled: "This part of the partner program is switched off.",
  forbidden: "Not allowed.",
  reason: "Give a reason of at least 5 characters.",
  amount: "Enter an amount such as 12.50 (or -12.50 to deduct).",
  currency: "That currency is not supported.",
  stripe_not_configured: "Stripe is not configured on this deployment.",
  unbacked_credit: "A credit can only cancel an earlier deduction. Positive amounts that no commission backs would never be paid out.",
  rejected: "This commission was rejected; it cannot be approved.",
  not_an_admin_hold: "This hold was set by a dispute. Only the dispute's outcome releases it.",
  held_by_dispute: "This commission is already held by an open dispute; that hold stays until the dispute ends.",
  reversal_pending: "A reversal of this transfer is still being confirmed by Stripe. Wait for it before requesting another.",
  transfer_confirmed: "The transfer is confirmed; resume the payout instead.",
  stripe_account_other_country: "This partner already has a Stripe account for another country, and Stripe never changes it. Their country must stay as it is.",
  stripe_account_unconfirmed: "A Stripe account was being created for this partner and Stripe never confirmed it. The partner can try payout setup again; after a day you can clear it on this page, once you have checked Stripe.",
  no_unconfirmed_account: "There is no unconfirmed Stripe account to clear for this partner.",
  account_may_be_created: "The account may still be created: the partner can try again for a day. Clear it after that.",
  cash_not_live: "This deployment uses a Stripe TEST key: no real money is paid here, so this email would not be true.",
  payout_open: "A payout to this partner is still open. Finish or cancel it first.",
  country_unknown: "Choose a country from the list.",
  cash_not_running: "Payouts in money are not running, so this email would not be true.",
  nobody_to_tell: "Every active partner has been told already.",
  count_changed: "The number of partners to tell has changed. Reload the page and check it again.",
  status_reserved: "This commission is in a payout being sent. Cancel or finish that payout first.",
  status_paid: "This commission is paid. Correct it with a balance adjustment instead.",
  disqualified: "This referral was disqualified.",
  transfer_may_exist: "A transfer may already exist at Stripe. Retry to reconcile it instead of cancelling.",
  paypal_payout_may_exist: "A PayPal payout may already exist for this. Retry to reconcile it, or void the recorded manual payment first.",
  not_manual_mode: "This payout was prepared for PayPal's automatic payouts, not for a person to send.",
  transaction_id: "Enter PayPal's 17-character transaction id, from the payment in PayPal's activity.",
  transaction_id_mismatch: "That is not the transaction id that was recorded. Check the payment in PayPal.",
  same_person: "The person who recorded a manual payment cannot also confirm it. Ask another administrator.",
  nothing_recorded: "No manual PayPal payment is recorded for this payout.",
  attempt_exists: "A PayPal payment is already recorded for this payout.",
  fee_policy_undecided: "Who pays PayPal's payout fee is not set (PARTNER_PAYPAL_FEE_BEARER).",
  no_confirmed_transfer: "No confirmed transfer to reverse.",
  more_than_owed: "That is more than the partner owes back.",
  more_than_transfer: "That is more than what remains of the transfer.",
  code: "Use 4-24 capital letters or digits for the code.",
  campaign: "Give the campaign a name of 3-60 characters.",
  percent: "Enter a percentage between 1 and 100.",
  annual_behaviour_unacknowledged: "Confirm that on an annual plan this discounts the whole first annual payment.",
  expires_at: "The end date must be in the future.",
  starts_at: "The start date must be before the end date.",
  max_redemptions: "The redemption limit must be a whole number of at least 1.",
  code_taken: "That code already exists.",
  stripe_refused: "Stripe refused the coupon. Nothing was created.",
  partner_suspended: "The partner is suspended.",
  link_format: "Use 3-30 letters or digits for the link name, with single hyphens between them (for example dami or dami-olu).",
  link_reserved: "That link name is reserved (RepGet's own words, or a source other sites use). Choose another.",
  link_taken: "Another partner has, or had, that link name. Choose another.",
};

/** Why a payout could not be prepared, in words. */
const SETTLEMENT_REASONS: Record<string, string> = {
  stripe_not_configured: "Stripe is not configured on this deployment.",
  payouts_disabled: "The payouts switch is off.",
  money_movement_blocked: "Live money movement is blocked (PARTNER_LIVE_PAYOUTS is not 'enabled').",
  onboarding_incomplete: "The partner's Stripe account is not ready for payouts.",
  not_found: "Partner not found.",
  payout_hold: "The partner's payouts are held.",
  partner_suspended: "The partner is suspended.",
  already_settled: "This month already has a payout for this partner and currency, or one is still being sent.",
  nothing_payable: "Nothing is payable yet.",
  negative_position: "Corrections still to deduct exceed what is payable.",
  no_threshold: "Automatic payouts are not offered in this currency.",
  below_threshold: "The payable amount is below the payout threshold.",
  cash_payouts_off: "Partners are paid in RepGet credits (PARTNER_PAYOUT_FORM is not 'cash').",
  paypal_not_verified: "The partner has not confirmed a PayPal address.",
  paypal_payouts_off: "PayPal payouts are off (PARTNER_PAYPAL_PAYOUTS).",
  fee_policy_undecided: "PARTNER_PAYPAL_FEE_BEARER is not set.",
  partner_fee_not_built: "PARTNER_PAYPAL_FEE_BEARER must be 'repget'.",
  country_not_supported: "PayPal payouts do not cover the partner's country.",
  paypal_not_configured: "PayPal is not configured on this deployment.",
  paypal_wrong_environment: "PayPal and Stripe are not in the same mode (test or live).",
};

async function admin(): Promise<AdminContext> {
  const who = await requireAdmin();
  return { kind: "admin", userId: who.userId, email: who.email };
}

function answer<T>(result: Result<T>): AdminAnswer<T> {
  if (result.ok) return { ok: true, data: result.value };
  const detail = result.detail ?? "";
  if (detail.startsWith("state_")) return { ok: false, error: `Not possible while the payout is "${detail.slice(6).replace(/_/g, " ")}".` };
  return { ok: false, error: MESSAGES[detail] ?? MESSAGES[result.reason] ?? `Refused: ${result.reason}` };
}

const invalid = (key = "invalid"): AdminAnswer<never> => ({ ok: false, error: MESSAGES[key] });

function moneyFrom(text: string, currency: string): Money | null {
  if (!amountTextSchema.safeParse(text).success) return null;
  try {
    return Money.parseDecimal(text, currency);
  } catch (error) {
    if (error instanceof InvalidAmountError || error instanceof UnsupportedCurrencyError) return null;
    throw error;
  }
}

function refresh() {
  revalidatePath("/admin/partners", "layout");
}

export async function approvePartnerApplicationAction(
  applicationId: string,
  note?: string,
  linkName?: string,
): Promise<AdminAnswer<{ partnerId: string }>> {
  const who = await admin();
  if (!idSchema.safeParse(applicationId).success) return { ok: false, error: MESSAGES.invalid };
  if (typeof linkName === "string" && linkName.length > 100) return invalid("link_format");
  const result = await approveApplication(partnerDeps(), who, applicationId, note?.trim() || null, linkName?.trim() || null);
  refresh();
  return result.ok ? { ok: true, data: { partnerId: result.value.partner.id } } : answer(result);
}

export async function changePartnerLinkNameAction(partnerId: string, reason: string, linkName: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  if (!idSchema.safeParse(partnerId).success) return { ok: false, error: MESSAGES.invalid };
  if (!reasonSchema.safeParse(reason).success) return { ok: false, error: MESSAGES.reason };
  if (typeof linkName !== "string" || linkName.length > 100) return invalid("link_format");
  const result = await changeReferralCode(partnerDeps(), who, partnerId, linkName, reason);
  refresh();
  if (!result.ok) return answer(result);
  return {
    ok: true,
    data: { message: result.value.changed ? `The link is now ?ref=${result.value.code}. The old one keeps working.` : "That is already the partner's link name." },
  };
}

export async function rejectPartnerApplicationAction(applicationId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(applicationId).success) return { ok: false, error: MESSAGES.invalid };
  if (!reasonSchema.safeParse(reason).success) return { ok: false, error: MESSAGES.reason };
  const result = await rejectApplication(partnerDeps(), who, applicationId, reason);
  refresh();
  return answer(result);
}

export async function setPartnerStatusAction(partnerId: string, status: "active" | "suspended", reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(partnerId).success || !["active", "suspended"].includes(status)) {
    return { ok: false, error: MESSAGES.invalid };
  }
  if (!reasonSchema.safeParse(reason).success) return { ok: false, error: MESSAGES.reason };
  const result = await setPartnerStatus(partnerDeps(), who, partnerId, status, reason);
  refresh();
  return answer(result);
}

/** Corrects the country a partner is paid in (use-cases/partner-country.ts). */
export async function changePartnerCountryAction(partnerId: string, reason: string, country: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  if (!idSchema.safeParse(partnerId).success || typeof country !== "string" || country.length > 4) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await changePartnerCountry(partnerDeps(), who, partnerId, country, reason);
  refresh();
  if (!result.ok) return answer(result);
  return { ok: true, data: { message: result.value.changed ? `Country changed to ${result.value.country}` : "That is already this partner's country" } };
}

/** Forgets a Stripe account creation that was never confirmed (use-cases/manage-payout-account.ts). */
export async function clearUnconfirmedAccountAction(partnerId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(partnerId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await clearUnconfirmedAccount(partnerDeps(), who, partnerId, reason);
  refresh();
  return answer(result);
}

/** Starts the one email telling partners that they are paid in money. `expected`: the number the administrator was shown. */
export async function startCashNoticeAction(expected: number, note: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  if (!Number.isInteger(expected) || expected < 1 || typeof note !== "string" || note.length > 500) return invalid();
  const result = await startCashNotice(partnerDeps(), who, expected, note.trim() || null);
  refresh();
  if (!result.ok) return answer(result);
  return { ok: true, data: { message: `The email is being sent to ${result.value.partners} ${result.value.partners === 1 ? "partner" : "partners"}` } };
}

export async function setPartnerPayoutHoldAction(partnerId: string, hold: boolean, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(partnerId).success) return { ok: false, error: MESSAGES.invalid };
  if (!reasonSchema.safeParse(reason).success) return { ok: false, error: MESSAGES.reason };
  const result = await setPayoutHold(partnerDeps(), who, partnerId, Boolean(hold), reason);
  refresh();
  return answer(result);
}

export async function setPartnerControlAction(key: string, enabled: boolean, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  const parsedKey = controlKeySchema.safeParse(key);
  if (!parsedKey.success) return { ok: false, error: MESSAGES.invalid };
  if (!reasonSchema.safeParse(reason).success) return { ok: false, error: MESSAGES.reason };
  const result = await setProgramControl(partnerDeps(), who, parsedKey.data, Boolean(enabled), reason);
  refresh();
  return answer(result);
}

/* ---------------------------------------------------------------- payouts */

export async function prepareSettlementNowAction(partnerId: string, currency: string, reason: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  const parsedCurrency = currencySchema.safeParse(currency);
  if (!idSchema.safeParse(partnerId).success || !parsedCurrency.success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await prepareSettlementNow(partnerDeps(), who, { partnerId, currency: parsedCurrency.data, reason });
  refresh();
  if (!result.ok) return answer(result);
  const outcome = result.value;
  if (outcome.kind === "created") return { ok: true, data: { message: "Payout prepared. It is being sent through Stripe now." } };
  return { ok: false, error: SETTLEMENT_REASONS[outcome.reason] ?? `Not prepared: ${outcome.reason}` };
}

export async function runMonthlySettlementsAction(reason: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await runMonthlySettlementsNow(partnerDeps(), who, reason);
  refresh();
  if (!result.ok) return answer(result);
  const { created, carriedForward, skipped } = result.value;
  return { ok: true, data: { message: `${created} prepared, ${carriedForward} carried forward, ${skipped} skipped.` } };
}

export async function retrySettlementAction(settlementId: string, reason: string): Promise<AdminAnswer<{ state: string }>> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await retrySettlement(partnerDeps(), who, settlementId, reason);
  refresh();
  if (!result.ok) return answer(result);
  if (result.value.state === "busy") return { ok: false, error: "Another worker is executing this payout right now. Reload in a minute." };
  return { ok: true, data: { state: result.value.state } };
}

export async function resumeSettlementAction(settlementId: string, reason: string): Promise<AdminAnswer<{ state: string }>> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await resumeSettlement(partnerDeps(), who, settlementId, reason);
  refresh();
  if (!result.ok) return answer(result);
  return { ok: true, data: { state: result.value.state } };
}

export async function cancelSettlementAction(settlementId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await cancelSettlement(partnerDeps(), who, settlementId, reason.trim());
  refresh();
  return answer(result);
}

/*
  Partners paid through PayPal, MANUAL mode (use-cases/paypal-payouts.ts): a
  person sends the money in PayPal and records PayPal's transaction id; a
  second person confirms it in PayPal before anything is settled; a recorded
  payment that did not go through is voided so it can be sent again.
*/

export async function recordManualPayPalPayoutAction(settlementId: string, reason: string, transactionId: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await recordManualPayPalPayout(partnerDeps(), who, { settlementId, transactionId, note: reason });
  refresh();
  return result.ok ? { ok: true, data: null } : answer(result);
}

export async function confirmManualPayPalPayoutAction(settlementId: string, reason: string, confirmation: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await confirmManualPayPalPayout(partnerDeps(), who, { settlementId, confirmation });
  refresh();
  return answer(result);
}

export async function voidManualPayPalPayoutAction(settlementId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await voidManualPayPalPayout(partnerDeps(), who, { settlementId, reason });
  refresh();
  return answer(result);
}

export async function requestTransferReversalAction(settlementId: string, amount: string, reason: string): Promise<AdminAnswer<{ status: string }>> {
  const who = await admin();
  if (!idSchema.safeParse(settlementId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const deps = partnerDeps();
  const detail = await adminSettlementDetail(deps, who, settlementId);
  if (!detail) return invalid("not_found");
  const money = moneyFrom(amount, detail.settlement.currency);
  if (!money || !money.isPositive()) return invalid("amount");
  const result = await requestTransferReversal(deps, who, { settlementId, amount: money.amount, reason });
  refresh();
  return answer(result);
}

export async function retryFailedStripeWorkAction(reason: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await retryFailedProviderEvents(partnerDeps(), who, reason);
  refresh();
  if (!result.ok) return answer(result);
  return { ok: true, data: { message: `${result.value.requeued} piece(s) of Stripe work queued again; the sweep processes them within minutes.` } };
}

export async function reconcileNowAction(reason: string): Promise<AdminAnswer<{ message: string }>> {
  const who = await admin();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await reconcileNow(partnerDeps(), who, reason);
  refresh();
  if (!result.ok) return answer(result);
  return { ok: true, data: { message: `${result.value.findings} finding(s) recorded as review cases; ${result.value.recovered} missed payment(s) queued again.` } };
}

/* ------------------------------------------------------------ commissions */

export async function approveCommissionAction(commissionId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(commissionId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await approveCommission(partnerDeps(), who, commissionId, reason);
  refresh();
  return answer(result);
}

export async function rejectCommissionAction(commissionId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(commissionId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await rejectCommission(partnerDeps(), who, commissionId, reason);
  refresh();
  return answer(result);
}

export async function holdCommissionAction(commissionId: string, hold: boolean, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(commissionId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await holdCommission(partnerDeps(), who, commissionId, Boolean(hold), reason);
  refresh();
  return answer(result);
}

export async function adjustPartnerBalanceAction(partnerId: string, currency: string, amount: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  const parsedCurrency = currencySchema.safeParse(currency);
  if (!idSchema.safeParse(partnerId).success) return invalid();
  if (!parsedCurrency.success) return invalid("currency");
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const money = moneyFrom(amount, parsedCurrency.data);
  if (!money || money.isZero()) return invalid("amount");
  const result = await adjustPartnerBalance(partnerDeps(), who, { partnerId, currency: money.code, amount: money.amount, reason });
  refresh();
  return answer(result);
}

/* ---------------------------------------------------------------- coupons */

export async function createPartnerCouponAction(partnerId: string, form: CouponForm): Promise<AdminAnswer<{ code: string }>> {
  const who = await admin();
  const parsed = couponFormSchema.safeParse(form);
  if (!idSchema.safeParse(partnerId).success || !parsed.success) return invalid();
  const values = parsed.data;
  const startsAt = utcDateFrom(values.startsAt);
  const expiresAt = utcDateFrom(values.expiresAt);
  if (startsAt === undefined) return invalid("starts_at");
  if (expiresAt === undefined) return invalid("expires_at");
  const maxRedemptions = values.maxRedemptions ? Number(values.maxRedemptions) : null;
  if (maxRedemptions !== null && (!Number.isInteger(maxRedemptions) || maxRedemptions < 1)) return invalid("max_redemptions");

  let percentOffBasisPoints: number | null = null;
  let amountOff: bigint | null = null;
  let currency: string | null = null;
  if (values.discountType === "fixed_amount") {
    const parsedCurrency = currencySchema.safeParse(values.currency ?? "");
    if (!parsedCurrency.success) return invalid("currency");
    const money = moneyFrom(values.amount ?? "", parsedCurrency.data);
    if (!money || !money.isPositive()) return invalid("amount");
    amountOff = money.amount;
    currency = money.code;
  } else {
    percentOffBasisPoints = percentToBasisPoints(values.percent ?? "");
    if (percentOffBasisPoints === null) return invalid("percent");
  }

  const result = await createPartnerCoupon(partnerDeps(), who, {
    partnerId,
    code: values.code,
    campaign: values.campaign,
    discountType: values.discountType,
    percentOffBasisPoints,
    amountOff,
    currency,
    startsAt,
    expiresAt,
    maxRedemptions,
    firstTimeTransaction: true,
    acknowledgeAnnualBehaviour: values.acknowledgeAnnualBehaviour === true,
  });
  refresh();
  return result.ok ? { ok: true, data: { code: result.value.code } } : answer(result);
}

export async function deactivatePartnerCouponAction(couponId: string, reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(couponId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await deactivatePartnerCoupon(partnerDeps(), who, couponId, reason);
  refresh();
  return answer(result);
}

/* ------------------------------------------------ review cases, attribution */

export async function resolveReviewCaseAction(caseId: string, outcome: "resolved" | "dismissed", reason: string): Promise<AdminAnswer> {
  const who = await admin();
  if (!idSchema.safeParse(caseId).success || !["resolved", "dismissed"].includes(outcome)) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await resolveReviewCase(partnerDeps(), who, { caseId, outcome, resolution: reason, reason });
  refresh();
  return answer(result);
}

export async function confirmAttributionAction(attributionId: string, reason: string): Promise<AdminAnswer<{ approved: number }>> {
  const who = await admin();
  if (!idSchema.safeParse(attributionId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await confirmAttribution(partnerDeps(), who, attributionId, reason);
  refresh();
  return answer(result);
}

export async function disqualifyAttributionAction(attributionId: string, reason: string): Promise<AdminAnswer<{ rejected: number }>> {
  const who = await admin();
  if (!idSchema.safeParse(attributionId).success) return invalid();
  if (!reasonSchema.safeParse(reason).success) return invalid("reason");
  const result = await disqualifyAttribution(partnerDeps(), who, attributionId, reason);
  refresh();
  return answer(result);
}
