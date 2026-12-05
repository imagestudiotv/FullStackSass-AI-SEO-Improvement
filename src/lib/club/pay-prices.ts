import "server-only";

import { isPayPalConfigured, payPalCheckoutPaused } from "@/lib/paypal/client";
import { isStripeConfigured } from "@/lib/stripe/client";

import { CLUB_PRODUCT_IDS, CLUB_PRODUCTS, type ClubProductId } from "./pay-config";

/**
 * Which ways a Network product can be paid for right now (docs/network.md,
 * "Owner setup"). A product is ON SALE for money only once its Stripe price
 * id is set (CLUB_PRODUCTS[id].stripeEnv): then card (when Stripe is
 * configured) and PayPal (when PayPal is configured and not paused; the
 * amount is pay-config's). Without the price id both buttons are hidden and
 * the page says "coming soon" - nothing can be bought that the owner has
 * not created. Promo credits pay for promotions whatever the money setup.
 */

export type PayMethods = { card: boolean; paypal: boolean; credits: boolean };

/** The product's Stripe price id, when the owner has set one ("price_..."). */
export function stripePriceFor(id: ClubProductId, env: Record<string, string | undefined> = process.env): string | null {
  const value = env[CLUB_PRODUCTS[id].stripeEnv]?.trim();
  return value && /^price_[A-Za-z0-9]+$/.test(value) ? value : null;
}

export function payMethodsFor(
  id: ClubProductId,
  env: Record<string, string | undefined> = process.env,
  providers: { stripe: boolean; paypal: boolean } = { stripe: isStripeConfigured(), paypal: isPayPalConfigured() && !payPalCheckoutPaused() },
): PayMethods {
  const priced = stripePriceFor(id, env) !== null;
  return {
    card: priced && providers.stripe,
    paypal: priced && providers.paypal,
    credits: Boolean(CLUB_PRODUCTS[id].payableWithCredits),
  };
}

/** Every product's methods, for a page. */
export function allPayMethods(env: Record<string, string | undefined> = process.env): Record<ClubProductId, PayMethods> {
  const providers = { stripe: isStripeConfigured(), paypal: isPayPalConfigured() && !payPalCheckoutPaused() };
  return Object.fromEntries(CLUB_PRODUCT_IDS.map((id) => [id, payMethodsFor(id, env, providers)])) as Record<ClubProductId, PayMethods>;
}

/** Can be paid with money (card or PayPal). */
export function onSale(methods: PayMethods): boolean {
  return methods.card || methods.paypal;
}
