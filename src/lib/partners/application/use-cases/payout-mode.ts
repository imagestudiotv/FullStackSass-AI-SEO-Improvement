import type { PartnerDeps } from "./deps";

/**
 * How partners are paid HERE, NOW - the one question every promise of money
 * asks first (the public page, the portal, the emails, the admin checklist).
 *
 *   credits       PARTNER_PAYOUT_FORM is not "cash": RepGet credits.
 *   cash_pending  cash is chosen, but no payout can run: no Stripe key, live
 *                 money not allowed (PARTNER_LIVE_PAYOUTS), or the
 *                 partner_payouts switch off. Balances are kept; nothing may
 *                 say that money is being paid, or when it will be.
 *   cash          payouts can run.
 *
 * The form and the live-money key are the deployment's; the switch is read
 * from the database on every call, so turning it changes every page at once.
 */
export type PayoutMode = "credits" | "cash_pending" | "cash";

export async function payoutMode(deps: PartnerDeps): Promise<PayoutMode> {
  if ((deps.settings.payoutForm?.() ?? "cash") === "credits") return "credits";
  const environment = deps.settings.environment();
  if (!environment || !deps.settings.moneyMovementAllowed(environment)) return "cash_pending";
  return (await deps.uow.repositories.controls.isEnabled("partner_payouts")) ? "cash" : "cash_pending";
}
