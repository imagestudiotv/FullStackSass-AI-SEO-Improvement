/**
 * What an administrator reads before recording a manual PayPal payment.
 * `problem`: why it must not be sent any more (use-cases/paypal-payouts.ts
 * manualSendProblem). Then it never says "send it", only how to record a
 * payment already sent, or to cancel.
 */

const WHY: Record<string, string> = {
  cash_payouts_off: "Partners are paid in RepGet credits again",
  payouts_disabled: "Payouts are switched off",
  money_movement_blocked: "Live money is not allowed on this deployment",
  paypal_payouts_off: "PayPal payouts are switched off",
  payout_hold: "This partner's payouts are on hold",
  partner_suspended: "This partner is suspended",
  paypal_address_changed: "The partner changed their PayPal address since this payout was prepared",
  paypal_account_not_verified: "The partner's PayPal address is no longer confirmed",
  allocations_changed: "A commission in this payout changed since (a refund, a hold or a review), so the amount is no longer right",
  country_not_supported: "PayPal payouts no longer cover the partner's country",
};

export function manualPayPalInstruction(input: { problem: string | null; amount: string; receiver: string | null }): string {
  const receiver = input.receiver ?? "the partner's confirmed PayPal address";
  const what = input.problem
    ? `${WHY[input.problem] ?? "This payout cannot be sent at the moment"}: do NOT send it now. Only record a payment of ${input.amount} already sent to ${receiver}; if there is none, cancel the payout.`
    : `If it was not sent yet, send exactly ${input.amount} in PayPal to ${receiver}.`;
  return `MANUAL payout. ${what} Then enter PayPal's transaction id. Nothing is settled until another administrator confirms it.`;
}
