import type { programReadiness } from "../application/use-cases/manage-program";

/**
 * Admin -> Affiliate program: what is in place, and what is missing, before
 * partners can be paid in money (docs/partner-program-launch.md, the switch).
 * Read from the deployment that is running and the switches in the database.
 * Says whether a secret is SET, never what it is.
 */

type Readiness = Awaited<ReturnType<typeof programReadiness>>;

/** ok: in place. missing: needed for cash. optional: off, and cash works without it. manual: only a person can check it. */
export type ChecklistState = "ok" | "missing" | "optional" | "manual";
export type ChecklistItem = { key: string; label: string; state: ChecklistState; value: string };
export type CashChecklist = { mode: "credits" | "cash_pending" | "cash"; headline: string; items: ChecklistItem[]; missing: string[] };

export function cashChecklist(
  readiness: Readiness,
  deployment: { connectWebhookSecret: boolean; countriesConfigured: boolean },
): CashChecklist {
  const { environment, controls, payPal } = readiness;
  const item = (key: string, label: string, ok: boolean, yes: string, no: string): ChecklistItem => ({ key, label, state: ok ? "ok" : "missing", value: ok ? yes : no });
  const payPalProblem =
    payPal.feeBearer !== "repget"
      ? "PARTNER_PAYPAL_FEE_BEARER is not 'repget'"
      : payPal.mode === "automated" && payPal.environment === null
        ? "PayPal credentials are missing for automated payouts"
        : payPal.mode === "automated" && payPal.environment !== environment
          ? "PayPal and Stripe are not in the same mode (test or live)"
          : payPal.countries.length === 0
            ? "PARTNER_PAYPAL_PAYOUT_COUNTRIES is empty"
            : null;

  const items: ChecklistItem[] = [
    {
      key: "stripe",
      label: "Stripe secret key (STRIPE_SECRET_KEY)",
      state: environment ? "ok" : "missing",
      value: environment === "live" ? "Set, live mode" : environment === "test" ? "Set, TEST mode: no real money moves" : "Not set",
    },
    item("webhook", "Connect webhook secret (STRIPE_CONNECT_WEBHOOK_SECRET)", deployment.connectWebhookSecret, "Set", "Not set: changes to a partner's Stripe account would not reach RepGet"),
    item("commissions", "Commission processing switch (partner_commissions)", controls.partner_commissions.enabled, "On", "Off: no new commission is recorded as owed"),
    item("live_money", "Live money (PARTNER_LIVE_PAYOUTS)", environment !== null && readiness.moneyMovementAllowed, environment === "test" ? "Not needed in test mode" : "Enabled", "Not 'enabled': nothing can be sent"),
    item("payouts", "Payouts switch (partner_payouts)", controls.partner_payouts.enabled, "On", "Off: no payout starts"),
    {
      key: "countries",
      label: "Bank payout countries (PARTNER_PAYOUT_COUNTRIES)",
      state: readiness.payoutCountries.length > 0 ? "ok" : "missing",
      value: `${readiness.payoutCountries.length} ${readiness.payoutCountries.length === 1 ? "country" : "countries"}${deployment.countriesConfigured ? "" : " (the default list)"}: ${readiness.payoutCountries.join(", ")}`,
    },
    {
      key: "paypal",
      label: "PayPal for other countries (PARTNER_PAYPAL_PAYOUTS)",
      // Chosen but unable to run is a fault; not chosen is a choice: partners elsewhere keep their balance.
      state: payPal.mode === "off" ? "optional" : payPalProblem ? "missing" : "ok",
      value:
        payPal.mode === "off"
          ? "Off: partners in other countries keep their balance until it is on"
          : (payPalProblem ?? `${payPal.mode === "manual" ? "Manual, two administrators" : "Automated"}: ${payPal.countries.join(", ")}`),
    },
    {
      key: "by_hand",
      label: "To check by hand in Stripe",
      state: "manual",
      value: "Connect is activated for the countries above, and the available balance covers the next run",
    },
    {
      key: "form",
      label: "The switch itself (PARTNER_PAYOUT_FORM), always last",
      state: readiness.payoutForm === "cash" ? "ok" : "optional",
      value: readiness.payoutForm === "cash" ? "cash" : "RepGet credits (not set to 'cash')",
    },
  ];
  const missing = items.filter((entry) => entry.state === "missing").map((entry) => entry.label);
  const running = environment !== null && readiness.moneyMovementAllowed && controls.partner_payouts.enabled;
  const mode = readiness.payoutForm === "credits" ? "credits" : running ? "cash" : "cash_pending";
  const headline =
    mode === "cash"
      ? environment === "live"
        ? "Partners are paid in money."
        : "Partners are paid in money, in TEST mode: no real money moves."
      : mode === "cash_pending"
        ? "Money is chosen, but no payout can run yet. Partners read that payouts start soon and that their balance is kept."
        : missing.length > 0
          ? "Partners are paid in RepGet credits. Something below is still missing before the switch to money."
          : "Partners are paid in RepGet credits. Everything this page can see is in place for the switch to money.";
  return { mode, headline, items, missing };
}
