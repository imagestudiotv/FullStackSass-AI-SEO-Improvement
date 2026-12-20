import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPurchases } from "@/lib/db/schema";
import type { Fulfilment } from "@/lib/paypal/orders";

import { failClubPurchase, fulfilClubPurchase } from "./fulfil";
import { PROMOTE_PATH } from "./pay-config";

/**
 * The Network's purchases paid with PayPal (one-off orders, lib/paypal/
 * orders.ts, purpose "club_purchase", reference = our club_purchases id).
 * The order machinery decides WHEN the money is real (captured, COMPLETED,
 * exactly our amount); this grants it, once (fulfil.ts). Pro and the yearly
 * dofollow paid with PayPal are one prepaid interval (no renewal).
 */
export const fulfilClubPayPalOrder: Fulfilment = async (row) => {
  const result = await fulfilClubPurchase(row.referenceId, {
    provider: "paypal",
    reference: row.id,
    amountCents: row.amountCents,
    currency: row.currency,
  });
  return result.granted || result.reason === "already";
};

/** Where the PayPal return page sends the buyer: the page they bought on, with the outcome. */
export async function clubPayPalReturnPath(purchaseId: string, state: string): Promise<string> {
  const [purchase] = await db.select({ details: clubPurchases.details }).from(clubPurchases).where(eq(clubPurchases.id, purchaseId)).limit(1);
  if (state === "voided" || state === "failed") await failClubPurchase(purchaseId);
  const path = purchase?.details?.returnPath;
  // Written by us (purchases.ts), still only ever the Network's pages or the sign-up's profile review.
  const base = path && /^\/(network\/|onboarding\/profile\?)/.test(path) ? path : PROMOTE_PATH;
  const paid = state === "completed" ? "success" : state === "voided" ? "cancelled" : state === "failed" ? "failed" : "pending";
  return `${base}${base.includes("?") ? "&" : "?"}paid=${paid}`;
}
