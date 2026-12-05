import "server-only";

import { eq } from "drizzle-orm";
import type Stripe from "stripe";

import { db } from "@/lib/db";
import { clubMemberships, clubPurchases, payments } from "@/lib/db/schema";
import { stripe } from "@/lib/stripe/client";

import { failClubPurchase, fulfilClubPurchase, isClubSubscription, syncClubMembership, type StripeSubscriptionFacts } from "./fulfil";

/**
 * The Network's purchases in RepGet's existing Stripe webhook
 * (lib/billing/stripe-events.ts asks these first and returns when they
 * answer): a Checkout session or subscription carrying metadata
 * clubPurchaseId is ours, never an add-on, a placement or a plan. So a
 * Network Pro subscription never reaches the plan sync (which would report
 * an unknown price). The event is already signature-verified and claimed;
 * everything here is idempotent (fulfil.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function clubPurchaseIdOf(metadata: Stripe.Metadata | null | undefined): string | null {
  const id = metadata?.clubPurchaseId;
  return id && UUID.test(id) ? id : null;
}

export function isClubSession(session: Pick<Stripe.Checkout.Session, "metadata">): boolean {
  return clubPurchaseIdOf(session.metadata) !== null;
}

/** The facts fulfil.ts needs from a Stripe subscription (period end lives on the item in this API version). */
export function subscriptionFacts(subscription: Stripe.Subscription): StripeSubscriptionFacts {
  const item = subscription.items?.data?.[0];
  return {
    id: subscription.id,
    status: subscription.status,
    currentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end || subscription.cancel_at),
    canceledAt: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : null,
  };
}

/** checkout.session.completed / async_payment_succeeded / async_payment_failed for one of our sessions. */
export async function handleClubCheckoutSession(session: Stripe.Checkout.Session, type: string): Promise<void> {
  const purchaseId = clubPurchaseIdOf(session.metadata)!;
  if (type === "checkout.session.async_payment_failed") {
    await failClubPurchase(purchaseId);
    return;
  }
  // A delayed method completes unpaid and settles later (async_payment_succeeded), or never.
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return;
  let subscription: StripeSubscriptionFacts | null = null;
  if (session.mode === "subscription" && session.subscription) {
    const id = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
    // Read now (the event body is a snapshot): the period end the membership starts with.
    subscription = subscriptionFacts(await stripe.subscriptions.retrieve(id));
  }
  await fulfilClubPurchase(purchaseId, {
    provider: "stripe",
    reference: session.id,
    amountCents: session.amount_total ?? null,
    currency: session.currency ?? null,
    subscription,
  });
}

/** Whether a subscription event / invoice is the Network's (metadata first, then our rows). */
export async function isClubStripeSubscription(subscriptionId: string | null, metadata: Stripe.Metadata | null | undefined): Promise<boolean> {
  if (clubPurchaseIdOf(metadata)) return true;
  if (!subscriptionId) return false;
  return isClubSubscription(subscriptionId);
}

/** A Network subscription changed: its membership follows what Stripe says now. */
export async function syncClubStripeSubscription(subscriptionId: string): Promise<void> {
  let subscription: Stripe.Subscription;
  try {
    subscription = await stripe.subscriptions.retrieve(subscriptionId);
  } catch (error) {
    if ((error as { statusCode?: number })?.statusCode === 404) return;
    throw error;
  }
  await syncClubMembership(subscriptionFacts(subscription));
}

/**
 * A Network subscription's invoice: the membership is re-synced, and a paid
 * or failed invoice is recorded in payments (Admin -> Payments), like a
 * plan's, under the workspace that bought it.
 */
export async function handleClubInvoice(invoice: Stripe.Invoice, subscriptionId: string, type: string): Promise<void> {
  await syncClubStripeSubscription(subscriptionId);
  if (!invoice.id) return;
  const [membership] = await db
    .select({ organizationId: clubMemberships.organizationId })
    .from(clubMemberships)
    .where(eq(clubMemberships.stripeSubscriptionId, subscriptionId))
    .limit(1);
  const [purchase] = membership?.organizationId
    ? [{ organizationId: membership.organizationId }]
    : await db.select({ organizationId: clubPurchases.organizationId }).from(clubPurchases).where(eq(clubPurchases.stripeSubscriptionId, subscriptionId)).limit(1);
  const organizationId = purchase?.organizationId;
  if (!organizationId) return;
  const status = type === "invoice.paid" ? "paid" : "failed";
  const amountCents = status === "paid" ? (invoice.amount_paid ?? 0) : (invoice.amount_due ?? 0);
  await db
    .insert(payments)
    .values({
      organizationId,
      provider: "stripe",
      externalId: invoice.id,
      amountCents,
      currency: invoice.currency ?? "eur",
      status,
      invoiceUrl: invoice.hosted_invoice_url ?? invoice.invoice_pdf ?? null,
      description: invoice.lines?.data?.[0]?.description ?? "RepGet Network",
      paidAt: invoice.status_transitions?.paid_at ? new Date(invoice.status_transitions.paid_at * 1000) : new Date(),
      providerSubscriptionId: subscriptionId,
    })
    .onConflictDoNothing({ target: [payments.provider, payments.externalId] });
}
