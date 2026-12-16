import type { CreditPack } from "../application/ports/repositories";
import type { PartnerDeps } from "../application/use-cases/deps";
import { payoutMode } from "../application/use-cases/payout-mode";
import { applicationCountries, payPalCountries } from "../application/use-cases/paypal-payouts";
import { PARTNER_CASH_COPY } from "@/lib/i18n/dec16-partner-cash";
import type { Locale } from "@/lib/i18n/config";
import { partnerCopy } from "./copy";
import { PAYOUT_STATUS_COPY } from "./payout-status-copy";

/**
 * What the public partner pages (/partners, /partner/apply) may say about how
 * partners are paid: the configuration that is actually running, never a
 * promise of a method that is switched off.
 *
 *   credits  the owner's decision of 2026-11-07, "credits now, cash later"
 *            (PARTNER_PAYOUT_FORM unset or "credits"): commissions become
 *            RepGet credits at the smallest credit pack's price.
 *   cash     PARTNER_PAYOUT_FORM=cash: Daniel's payout wording - bank
 *            payouts through Stripe Connect, or PayPal where available -
 *            exactly as he wrote it, but only while payouts can RUN
 *            (`running`: live money allowed and the partner_payouts switch
 *            on, use-cases/payout-mode.ts). Until then the pages say that
 *            payouts start soon and balances are kept. PayPal is named only
 *            while PayPal payouts can run somewhere (`paypal`).
 *
 * `countries` are the ones an application is accepted from: every country
 * while partners are paid in credits; otherwise Stripe's, plus
 * PayPal's while PayPal payouts can run (use-cases/paypal-payouts.ts), the
 * same list the server checks.
 */
export type PublicPayoutTerms =
  | { form: "credits"; pack: CreditPack | null; countries: string[] }
  | { form: "cash"; running: boolean; paypal: boolean; countries: string[] };

export async function publicPayoutTerms(deps: PartnerDeps): Promise<PublicPayoutTerms> {
  const countries = applicationCountries(deps);
  const mode = await payoutMode(deps);
  if (mode !== "credits") return { form: "cash", running: mode === "cash", paypal: payPalCountries(deps).length > 0, countries };
  return { form: "credits", pack: await deps.uow.repositories.credits.smallestPack(), countries };
}

/** The wording the public pages use: one word for the four situations above. */
export type PayoutWording = "credits" | "pending" | "bank" | "bank_and_paypal";

export function payoutWording(terms: PublicPayoutTerms): PayoutWording {
  if (terms.form === "credits") return "credits";
  if (!terms.running) return "pending";
  return terms.paypal ? "bank_and_paypal" : "bank";
}

/** /partners' meta description: it promises cash only while cash is being paid. */
export async function partnersMetaDescription(deps: PartnerDeps, locale: Locale): Promise<string> {
  const mode = await payoutMode(deps);
  if (mode === "credits") return PAYOUT_STATUS_COPY[locale].creditsMetaDescription;
  return mode === "cash" ? partnerCopy(locale).page.metaDescription : PARTNER_CASH_COPY[locale].page.pending.metaDescription;
}

/** Under the application's country list. */
export function countryHint(terms: PublicPayoutTerms, locale: Locale): string {
  const apply = partnerCopy(locale).portal.apply;
  const cash = PARTNER_CASH_COPY[locale].page;
  return { credits: apply.countryHintCredits, pending: cash.pending.countryHint, bank: cash.bankOnly.countryHint, bank_and_paypal: apply.countryHint }[payoutWording(terms)];
}
