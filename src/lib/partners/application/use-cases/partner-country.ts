import { CREDIT_PARTNER_COUNTRIES } from "../../domain/policies/countries";
import { MIN_REASON_LENGTH, type AdminContext } from "../contracts/commands";
import { fail, ok, type Result } from "../contracts/results";
import type { PartnerDeps } from "./deps";
import { payPalPayoutAvailability } from "./paypal-payouts";

/** Every country an administrator may choose (the application's own list). */
export function partnerCountries(): string[] {
  return [...CREDIT_PARTNER_COUNTRIES];
}

/**
 * Corrects the country a partner is paid in. It decides the methods they can
 * use and the country their Stripe account is created in, so it is refused:
 *
 *   - while a Stripe account exists, or is being created, for another
 *     country (Stripe never changes an account's country: a change here would
 *     describe an account that is not the one being paid). One whose creation
 *     was never confirmed is cleared first (clearUnconfirmedAccount);
 *   - while a payout to them is open: it was prepared under the old country.
 *
 * Under the partner's row lock, which a new payout and the reservation of a
 * Stripe account take too, so neither can start between the checks and the
 * change. Nothing financial is touched: the balance stays as it is.
 */
export async function changePartnerCountry(
  deps: PartnerDeps,
  admin: AdminContext,
  partnerId: string,
  requested: string,
  reason: string,
): Promise<Result<{ country: string; changed: boolean }>> {
  if (reason.trim().length < MIN_REASON_LENGTH) return fail("invalid", "reason");
  const country = requested.trim().toUpperCase();
  if (!(CREDIT_PARTNER_COUNTRIES as readonly string[]).includes(country)) return fail("invalid", "country_unknown");
  return deps.uow.transaction(async (repos) => {
    const partner = await repos.partners.lock(partnerId);
    if (!partner) return fail("not_found");
    if (partner.country === country) return ok({ country, changed: false });
    for (const environment of ["test", "live"] as const) {
      const account = await repos.stripeAccounts.find(partnerId, environment);
      if (account && account.country?.toUpperCase() !== country) return fail("conflict", account.stripeAccountId ? "stripe_account_other_country" : "stripe_account_unconfirmed");
      const { total } = await repos.reporting.settlements({ environment, partnerId, excludeStates: ["paid", "canceled"], offset: 0, limit: 1 });
      if (total > 0) return fail("conflict", "payout_open");
    }
    const now = deps.clock.now();
    await repos.partners.setCountry(partnerId, country, now);
    // PayPal chosen, but not offered in the new country: back to the bank payout, which the partner is then asked to set up.
    const method = await repos.paypalPayouts.payoutMethodOf(partnerId);
    const methodReset = method === "paypal" && !payPalPayoutAvailability(deps, { country }).available;
    if (methodReset) await repos.paypalPayouts.setPayoutMethod(partnerId, "stripe", now);
    await repos.audit.record({
      actorEmail: admin.email,
      action: "partner.country_changed",
      targetType: "partner",
      targetId: partnerId,
      summary: `Changed the payout country of ${partner.contactEmail} from ${partner.country ?? "none"} to ${country}`,
      detail: { from: partner.country ?? "none", to: country, reason: reason.trim(), ...(methodReset ? { payoutMethod: "paypal to stripe" } : {}) },
    });
    return ok({ country, changed: true });
  });
}
