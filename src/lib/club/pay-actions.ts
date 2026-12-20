"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { clubMemberships, clubPurchases } from "@/lib/db/schema";
import { getOrCreateCustomer } from "@/lib/stripe/customer";
import { stripe } from "@/lib/stripe/client";

import { canActAs } from "./ownership";
import { CLUB_PRODUCTS, isClubProductId, type ClubProductId } from "./pay-config";
import { payMethodsFor, stripePriceFor } from "./pay-prices";
import { buyWithPromoCredits, checkPurchase, createPendingPurchase, type PurchaseError, type RequestInput } from "./purchases";
import { removeShowcaseItem, saveContacts, saveShowcaseItem, showcaseActive, type ContactsError, type ShowcaseError } from "./showcase";

/**
 * The Network's paid actions from the browser (docs/network.md,
 * "Payments"). Each checks the session and that the member may act as the
 * profile; the browser sends only WHICH product and profile - the price,
 * the amount and what is granted are the server's. Nothing here grants a
 * paid product: card and PayPal payments are granted by their verified
 * webhook / settle (fulfil.ts), promo credits inside the spend's transaction.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Fail<E extends string> = { ok: false; error: E | "signin" | "generic" | "unavailable" };

async function signedInUser(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

function appUrl(): string {
  const url = process.env.NEXT_PUBLIC_APP_URL;
  if (!url) throw new Error("NEXT_PUBLIC_APP_URL is not set");
  return url.replace(/\/+$/, "");
}

function withParam(path: string, key: string, value: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}`;
}

export type CheckoutInput = {
  product: string;
  profileId: string;
  method: "card" | "paypal";
  postId?: string | null;
  request?: Partial<RequestInput> | null;
  /** Business Pro chosen while joining: paid or not, the buyer comes back to the sign-up's profile review. */
  joining?: boolean;
};

/** Starts a card (Stripe Checkout) or PayPal payment; answers the address to send the buyer to. */
export async function startClubCheckoutAction(input: CheckoutInput): Promise<{ ok: true; url: string } | Fail<PurchaseError>> {
  const userId = await signedInUser();
  if (!userId) return { ok: false, error: "signin" };
  if (!isClubProductId(input.product) || !UUID.test(String(input.profileId))) return { ok: false, error: "unavailable" };
  const productId: ClubProductId = input.product;
  const product = CLUB_PRODUCTS[productId];
  const methods = payMethodsFor(productId);
  const method = input.method === "paypal" ? "paypal" : "card";
  if (!methods[method]) return { ok: false, error: "unavailable" };
  const checked = await checkPurchase({ userId, profileId: input.profileId, product: productId, postId: input.postId ?? null, request: input.request ?? null, joining: input.joining === true });
  if (!checked.ok) return checked;
  const purchaseId = await createPendingPurchase({ product: productId, provider: method === "card" ? "stripe" : "paypal", target: checked.target, userId, details: checked.details });
  const base = appUrl();
  const back = checked.details.returnPath ?? "/network/promote";
  try {
    if (method === "paypal") {
      const { startOrder } = await import("@/lib/paypal/orders");
      const started = await startOrder({
        purpose: "club_purchase",
        organizationId: checked.target.organizationId,
        referenceId: purchaseId,
        amountCents: product.cents,
        currency: "eur",
        description: `RepGet Network - ${productId.replace(/_/g, " ")}`,
        userId,
        returnUrl: (rowId) => `${base}/api/paypal/orders/return?row=${rowId}&outcome=success`,
        cancelUrl: (rowId) => `${base}/api/paypal/orders/return?row=${rowId}&outcome=cancelled`,
      });
      if (started.kind !== "started") return { ok: false, error: "generic" };
      await db.update(clubPurchases).set({ paypalOrderId: started.rowId, updatedAt: new Date() }).where(eq(clubPurchases.id, purchaseId));
      return { ok: true, url: started.url };
    }
    const price = stripePriceFor(productId)!;
    const customer = await getOrCreateCustomer(checked.target.organizationId);
    const metadata = { clubPurchaseId: purchaseId, clubProduct: productId, clubProfileId: checked.target.profileId, organizationId: checked.target.organizationId };
    const session = await stripe.checkout.sessions.create({
      mode: product.interval ? "subscription" : "payment",
      customer,
      line_items: [{ price, quantity: 1 }],
      success_url: `${base}${withParam(back, "paid", "success")}`,
      cancel_url: `${base}${withParam(back, "paid", "cancelled")}`,
      // The webhook reads this; without it a payment could not be matched to what it bought.
      metadata,
      ...(product.interval ? { subscription_data: { metadata } } : {}),
    });
    if (!session.url) return { ok: false, error: "generic" };
    await db.update(clubPurchases).set({ stripeSessionId: session.id, updatedAt: new Date() }).where(eq(clubPurchases.id, purchaseId));
    return { ok: true, url: session.url };
  } catch (error) {
    console.error(`[club-pay] could not start the ${method} checkout of ${purchaseId}`, error);
    await db.update(clubPurchases).set({ status: "failed", updatedAt: new Date() }).where(and(eq(clubPurchases.id, purchaseId), eq(clubPurchases.status, "pending")));
    return { ok: false, error: "generic" };
  }
}

/** Pays a promotion (or the newsletter spotlight) with promo credits, at once. */
export async function buyWithCreditsAction(input: {
  product: string;
  profileId: string;
  key: string;
  postId?: string | null;
  request?: Partial<RequestInput> | null;
}): Promise<{ ok: true } | (Fail<PurchaseError> & { price?: number; balance?: number })> {
  const userId = await signedInUser();
  if (!userId) return { ok: false, error: "signin" };
  if (!isClubProductId(input.product) || !UUID.test(String(input.profileId)) || !/^[A-Za-z0-9-]{8,64}$/.test(String(input.key))) return { ok: false, error: "unavailable" };
  const result = await buyWithPromoCredits({ userId, profileId: input.profileId, product: input.product, key: input.key, postId: input.postId ?? null, request: input.request ?? null });
  if (!result.ok) return result;
  revalidatePath("/network/promote");
  revalidatePath("/network/credits");
  revalidatePath("/network");
  return { ok: true };
}

/** Stops a card subscription (Pro, yearly dofollow) renewing; it runs to the end of the period paid. */
export async function cancelRenewalAction(membershipId: string): Promise<{ ok: true } | Fail<"not_found">> {
  const userId = await signedInUser();
  if (!userId) return { ok: false, error: "signin" };
  if (!UUID.test(String(membershipId))) return { ok: false, error: "not_found" };
  const [membership] = await db
    .select({ profileId: clubMemberships.profileId, stripeSubscriptionId: clubMemberships.stripeSubscriptionId })
    .from(clubMemberships)
    .where(eq(clubMemberships.id, membershipId))
    .limit(1);
  if (!membership?.stripeSubscriptionId || !(await canActAs(userId, membership.profileId))) return { ok: false, error: "not_found" };
  try {
    await stripe.subscriptions.update(membership.stripeSubscriptionId, { cancel_at_period_end: true });
    // The webhook records it too; written now so the page says so at once.
    await db.update(clubMemberships).set({ cancelAtPeriodEnd: true, updatedAt: new Date() }).where(eq(clubMemberships.id, membershipId));
  } catch (error) {
    console.error(`[club-pay] could not stop the renewal of ${membershipId}`, error);
    return { ok: false, error: "generic" };
  }
  revalidatePath("/network/pro");
  revalidatePath("/network/link");
  return { ok: true };
}

/** The showcase editor: only for a profile that bought it (any plan: the design does not gate it on Pro). */
async function showcaseOwner(profileId: string): Promise<{ userId: string } | Fail<"locked" | "no_profile">> {
  const userId = await signedInUser();
  if (!userId) return { ok: false, error: "signin" };
  if (!UUID.test(String(profileId)) || !(await canActAs(userId, profileId))) return { ok: false, error: "no_profile" };
  if (!(await showcaseActive(profileId))) return { ok: false, error: "locked" };
  return { userId };
}

export async function saveShowcaseItemAction(input: {
  profileId: string;
  position: number;
  title: string;
  description?: string;
  url?: string;
  imageUrl?: string;
  icon?: string;
}): Promise<{ ok: true } | Fail<ShowcaseError | "locked" | "no_profile">> {
  const owner = await showcaseOwner(input.profileId);
  if ("ok" in owner) return owner;
  const result = await saveShowcaseItem(input.profileId, input);
  if (result.ok) revalidatePath("/network/showcase");
  if (result.ok) revalidatePath("/network/u/[handle]", "page");
  return result;
}

export async function removeShowcaseItemAction(profileId: string, position: number): Promise<{ ok: true } | Fail<"locked" | "no_profile">> {
  const owner = await showcaseOwner(profileId);
  if ("ok" in owner) return owner;
  await removeShowcaseItem(profileId, position);
  revalidatePath("/network/showcase");
  revalidatePath("/network/u/[handle]", "page");
  return { ok: true };
}

/** The profile's public contact details (every plan: the design's Contact card; Pro's page edits the booking link too). */
export async function saveContactsAction(input: {
  profileId: string;
  email?: string;
  phone?: string;
  contactUrl?: string;
  bookingUrl?: string;
}): Promise<{ ok: true } | Fail<ContactsError | "no_profile">> {
  const userId = await signedInUser();
  if (!userId) return { ok: false, error: "signin" };
  if (!UUID.test(String(input.profileId)) || !(await canActAs(userId, input.profileId))) return { ok: false, error: "no_profile" };
  const result = await saveContacts(input.profileId, input);
  if (result.ok) revalidatePath("/network/pro");
  return result;
}
