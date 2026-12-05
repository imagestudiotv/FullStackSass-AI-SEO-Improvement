import { eq, ne } from "drizzle-orm";
import type Stripe from "stripe";

import { addonPaymentFailed, fulfilAddonPurchase } from "@/lib/addons/fulfil";
import { cancellationOps } from "@/lib/billing/checkout-providers";
import { adminEmails } from "@/lib/admin/guard";
import { recordStripeLaunchPrice } from "@/lib/billing/launch-price";
import { matchOfferToPlan, OFFER_KEY, repgetCouponOn } from "@/lib/billing/repget-subscription";
import { grantWinbackBonus } from "@/lib/billing/winback";
import {
  syncProviderSubscription,
  type SubscriptionSnapshot,
  type SyncResult,
} from "@/lib/billing/subscription-sync";
import { confirmSponsorship, isSponsorshipSession } from "@/lib/blog/sponsorship";
import { handleClubCheckoutSession, handleClubInvoice, isClubSession, isClubStripeSubscription, syncClubStripeSubscription } from "@/lib/club/stripe-club";
import { reportFirstPayment } from "@/lib/conversions/conversions";
import { reportMetaPurchase } from "@/lib/conversions/meta-purchases";
import { db } from "@/lib/db";
import type { Executor } from "@/lib/db/types";
import { emailLayout, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { billingCustomers, organization, payments, plans, subscriptions } from "@/lib/db/schema";
import { PARTNER_PLATFORM_EVENTS } from "@/lib/partners/infrastructure/stripe/event-normalizer";
import { convertReferral } from "@/lib/referrals/core";
import { stripe } from "@/lib/stripe/client";

/**
 * What a verified Stripe event does. Shared by the webhook route and the
 * webhook-recovery job, which replays a stored event whose worker died.
 *
 * Every subscription change goes through syncProviderSubscription, which
 * reads the subscription from Stripe under a per-subscription lock: the
 * event body says only WHICH subscription changed, never what it is now.
 */

function periodFor(subscription: Stripe.Subscription) {
  /**
   * current_period_start/end were REMOVED from the Subscription object and now
   * live on each subscription ITEM. Reading them from the root yields
   * undefined, which becomes an Invalid Date in Postgres.
   */
  const item = subscription.items.data[0];
  return {
    currentPeriodStart: item?.current_period_start
      ? new Date(item.current_period_start * 1000)
      : null,
    currentPeriodEnd: item?.current_period_end
      ? new Date(item.current_period_end * 1000)
      : null,
  };
}

/**
 * Whether, and when, the subscription is set to stop.
 *
 * Stripe has two ways to say it: cancel_at_period_end (the older "at the end
 * of this period") and cancel_at (a scheduled date). The newer customer
 * portal can set cancel_at ALONE; reading only the first left such a
 * subscription "renewing" everywhere - the Billing page, the trial reminder,
 * the cancellation email. Either one now counts, and the date is kept: from
 * cancel_at when given, else the period's end.
 */
export function cancellationFor(subscription: Pick<Stripe.Subscription, "cancel_at" | "cancel_at_period_end" | "items">) {
  // A real timestamp only: absent or null is "nothing scheduled".
  const scheduled = Boolean(subscription.cancel_at_period_end) || Boolean(subscription.cancel_at);
  const at = subscription.cancel_at
    ? new Date(subscription.cancel_at * 1000)
    : subscription.cancel_at_period_end
      ? periodFor(subscription as Stripe.Subscription).currentPeriodEnd
      : null;
  return { cancelAtPeriodEnd: scheduled, cancelAt: scheduled ? at : null };
}

type Reader = Pick<Executor, "select">;

async function planIdForSubscription(
  reader: Reader,
  subscription: Stripe.Subscription,
): Promise<string | null> {
  const priceId = subscription.items.data[0]?.price?.id;
  if (!priceId) return null;
  const [plan] = await reader
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.stripePriceId, priceId))
    .limit(1);
  return plan?.id ?? null;
}

/**
 * Finds the organization a subscription belongs to.
 *
 * Metadata is only trusted while that workspace still EXISTS: Stripe keeps
 * the id it was given at checkout forever. A deleted workspace falls through
 * to the customer mapping, and when that finds nothing the subscription is
 * reported as having no owner.
 */
async function organizationIdFor(
  reader: Reader,
  subscription: Stripe.Subscription,
): Promise<string | null> {
  const fromMetadata = subscription.metadata?.organizationId;
  if (fromMetadata) {
    const [exists] = await reader
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.id, fromMetadata))
      .limit(1);
    if (exists) return fromMetadata;
    console.error(
      `[stripe-webhook] subscription ${subscription.id} names deleted organization ${fromMetadata}`,
    );
  }

  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  const [owner] = await reader
    .select({ organizationId: billingCustomers.organizationId })
    .from(billingCustomers)
    .where(eq(billingCustomers.stripeCustomerId, customerId))
    .limit(1);
  if (owner) return owner.organizationId;

  const [row] = await reader
    .select({ organizationId: subscriptions.organizationId })
    .from(subscriptions)
    .where(eq(subscriptions.stripeCustomerId, customerId))
    .limit(1);
  return row?.organizationId ?? null;
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "resource_missing"
  );
}

/**
 * Records a Stripe subscription as Stripe has it NOW. See subscription-sync.ts
 * for the rules; this only turns Stripe's object into a snapshot.
 */
export async function syncStripeSubscription(
  subscriptionId: string,
  stripeSessionId: string | null = null,
): Promise<SyncResult> {
  // What the load below read from Stripe, for the checks after the sync.
  const seen: { last: { subscription: Stripe.Subscription; priceId: string | null; planId: string | null } | null } = { last: null };
  const result = await syncProviderSubscription(
    db,
    {
      provider: "stripe",
      providerSubscriptionId: subscriptionId,
      load: async (tx): Promise<SubscriptionSnapshot | null> => {
        let subscription: Stripe.Subscription;
        try {
          // Discounts expanded, so their coupon can be read (the launch price, below).
          subscription = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["discounts"] });
        } catch (error) {
          if (isNotFound(error)) return null;
          throw error;
        }
        const customerId =
          typeof subscription.customer === "string"
            ? subscription.customer
            : subscription.customer.id;
        const planId = await planIdForSubscription(tx, subscription);
        seen.last = { subscription, priceId: subscription.items.data[0]?.price?.id ?? null, planId };
        return {
          organizationId: await organizationIdFor(tx, subscription),
          claimedOrganizationId: subscription.metadata?.organizationId ?? null,
          claimedWebsiteId: subscription.metadata?.websiteId ?? null,
          checkoutId: subscription.metadata?.checkoutId ?? null,
          stripeSessionId,
          values: {
            status: subscription.status,
            ...periodFor(subscription),
            ...cancellationFor(subscription),
            stripeCustomerId: customerId,
            // Keep the existing plan if the price is not one of ours.
            ...(planId ? { planId } : {}),
          },
        };
      },
    },
    cancellationOps,
  );

  if (!["updated", "attached", "replaced"].includes(result.outcome)) {
    // Logged rather than thrown: none of these is fixed by a retry.
    console.warn(
      `[stripe-webhook] subscription ${subscriptionId}: ${result.outcome}${
        result.cancellationOwed ? (result.cancelled ? " (cancelled)" : " (cancellation owed)") : ""
      }`,
    );
  }

  const last = seen.last;
  if (last) {
    // The launch price as Stripe has it now, for the plan screen (lib/billing/launch-price.ts).
    await recordStripeLaunchPrice(db, subscriptionId, {
      offer: Boolean(last.subscription.metadata?.[OFFER_KEY]),
      coupon: repgetCouponOn(last.subscription.discounts),
    });
    if (last.priceId && !last.planId && !ENDED_STATUSES.includes(last.subscription.status)) {
      await alertUnknownPrice(subscriptionId, last.priceId);
    }
  }
  return result;
}

const ENDED_STATUSES: readonly string[] = ["canceled", "incomplete_expired"];

/**
 * A subscription on a Stripe price no plan row has: its row keeps its earlier
 * plan, so the screens and the allowances say the old plan (live test
 * 2026-11-29: a plan changed in Stripe's dashboard made an ad-hoc price, and
 * the subscription silently stayed on the old row). Said loudly, to the log
 * and to the administrators. Never throws: the rest of the sync stands.
 */
async function alertUnknownPrice(subscriptionId: string, priceId: string): Promise<void> {
  const subject = "Action needed: a Stripe subscription is on a price RepGet does not know";
  console.error(
    `[stripe-webhook] subscription ${subscriptionId} is on price ${priceId}, which matches no plan's stripe_price_id: its plan was NOT updated`,
  );
  const lines = [
    `Stripe subscription ${subscriptionId} is on price ${priceId}, which is not the Stripe price of any RepGet plan.`,
    "RepGet kept the plan it had before, so Billing, the plan's allowances and Admin still show that plan.",
    "What to do: in Stripe, move the subscription onto the plan's own price (Products, the plan's listed price), not a new one made in the dashboard.",
  ];
  try {
    const html = emailLayout({ heading: "Unknown Stripe price", preheader: lines[0], body: lines.map((line) => emailText(escapeHtml(line))).join("") });
    for (const address of adminEmails()) {
      await sendEmail({ to: address, subject, html, text: lines.join("\n\n") });
    }
  } catch (error) {
    console.error("[stripe-webhook] could not tell staff about an unknown Stripe price", error);
  }
}

/** Where the subscription id lives on an invoice, old and new API shapes. */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const line = invoice.lines?.data?.[0];
  const fromParent = invoice.parent?.subscription_details?.subscription;
  return (
    (typeof fromParent === "string" ? fromParent : (fromParent?.id ?? null)) ??
    (typeof line?.subscription === "string"
      ? line.subscription
      : (line?.subscription?.id ?? null))
  );
}

/**
 * An add-on's money has arrived, or there was none to take (a 100% discount).
 *
 * Completing a checkout does not say that. A delayed method (SEPA, for one)
 * completes the checkout with payment_status "unpaid" and settles days later, or
 * never: its credits wait for checkout.session.async_payment_succeeded, and a
 * failure grants nothing. Read from the session, so it holds for a stored event
 * the recovery job replays, in whatever order the events came.
 */
async function fulfilSettledAddon(session: Stripe.Checkout.Session): Promise<void> {
  const organizationId = session.metadata?.organizationId;
  const addonId = session.metadata?.addonId;
  if (!organizationId || !addonId) {
    console.error(
      `[stripe-webhook] payment session ${session.id} has no addon metadata`,
    );
    return;
  }
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") return;
  await fulfilAddonPurchase({
    organizationId,
    addonId,
    stripeSessionId: session.id,
    amountTotal: session.amount_total,
    currency: session.currency,
    // Credits bought for a quote (lib/credits/quote-topup.ts): the row that says how many.
    topupId: session.metadata?.topupId ?? null,
  });
}

/**
 * Handles one verified Stripe event. Throws when it should be retried.
 *
 * Billing first; then the cash partner program records the affiliate work
 * the event implies (lib/partners/presentation/webhooks.ts) - durably, in
 * this same attempt, before the webhook route or the recovery job marks the
 * event complete. A failure there throws, so the event is retried; the
 * billing work above is idempotent.
 */
export async function processStripeEvent(event: Stripe.Event): Promise<void> {
  await processBillingEvent(event);
  if ((PARTNER_PLATFORM_EVENTS as readonly string[]).includes(event.type)) {
    // Imported on demand: billing does not depend on the partner program's module graph.
    const { recordPartnerPlatformWork } = await import("@/lib/partners/presentation/webhooks");
    await recordPartnerPlatformWork(event);
  }
}

async function processBillingEvent(event: Stripe.Event): Promise<void> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;

      // The Network (docs/network.md "Payments"): a session carrying clubPurchaseId is a Network purchase.
      if (isClubSession(session)) {
        await handleClubCheckoutSession(session, event.type);
        return;
      }

      /*
        A "Get Featured" payment on RepGet's blog (lib/blog/sponsorship.ts)
        carries its request's id. It is a placement, not an add-on, and
        confirmSponsorship checks it against the stored request.
      */
      if (session.mode === "payment" && isSponsorshipSession(session)) {
        await confirmSponsorship(session);
        return;
      }

      /**
       * Other one-off payments are add-ons. This is the ONLY place they are
       * recorded — the success redirect cannot be trusted.
       */
      if (session.mode === "payment") {
        await fulfilSettledAddon(session);
        return;
      }

      if (session.mode !== "subscription" || !session.subscription) return;
      const subscriptionId =
        typeof session.subscription === "string"
          ? session.subscription
          : session.subscription.id;
      await syncStripeSubscription(subscriptionId, session.id);
      return;
    }

    /*
      Add-ons only. A subscription's money is read from its invoices, and a
      "Get Featured" checkout takes cards only (lib/blog/sponsorship-actions.ts),
      so it is paid when it completes and never comes through here.
    */
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (isClubSession(session)) {
        await handleClubCheckoutSession(session, event.type);
        return;
      }
      if (session.mode === "payment" && !isSponsorshipSession(session)) await fulfilSettledAddon(session);
      return;
    }

    case "checkout.session.async_payment_failed": {
      const session = event.data.object;
      if (isClubSession(session)) {
        await handleClubCheckoutSession(session, event.type);
        return;
      }
      if (session.mode !== "payment" || isSponsorshipSession(session)) return;
      const organizationId = session.metadata?.organizationId;
      const addonId = session.metadata?.addonId;
      if (organizationId && addonId) {
        await addonPaymentFailed({ organizationId, addonId, stripeSessionId: session.id, topupId: session.metadata?.topupId ?? null });
      }
      return;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      /*
        Only the id is taken from the event. Its body is a snapshot from when
        the event was created, and a delayed "updated" carrying an old active
        snapshot after a "deleted" used to bring a cancelled plan back.
      */
      // A Network Pro / yearly dofollow subscription is not a plan: its membership follows it instead.
      if (await isClubStripeSubscription(event.data.object.id, event.data.object.metadata)) {
        await syncClubStripeSubscription(event.data.object.id);
        return;
      }
      // A plan changed at any time: its REPGET launch-price coupon follows it (lib/billing/repget-subscription.ts).
      if (event.type === "customer.subscription.updated") await matchOfferToPlan(event.data.object);
      await syncStripeSubscription(event.data.object.id);
      return;
    }

    case "invoice.payment_failed":
    case "invoice.paid": {
      const invoice = event.data.object;
      const subscriptionId = invoiceSubscriptionId(invoice);
      if (!subscriptionId) {
        console.error(
          `[stripe-webhook] ${event.type} ${invoice.id} carries no subscription id`,
        );
        return;
      }

      // A Network subscription's invoice (Pro, yearly dofollow): recorded and synced apart from the plans.
      if (await isClubStripeSubscription(subscriptionId, invoice.parent?.subscription_details?.metadata)) {
        await handleClubInvoice(invoice, subscriptionId, event.type);
        return;
      }

      /*
        A launch-price subscription charged without its discount: the plan
        changed where the coupon did not follow. Corrected for the payments to
        come, and staff told of one already paid. Only then is Stripe asked,
        not on every renewal.
      */
      const offerMetadata = invoice.parent?.subscription_details?.metadata;
      const undiscounted = invoice.subtotal > 0 && !(invoice.total_discount_amounts ?? []).some((row) => row.amount > 0);
      if (offerMetadata?.[OFFER_KEY] && undiscounted) {
        await matchOfferToPlan({ id: subscriptionId, metadata: offerMetadata }, event.type === "invoice.paid" ? invoice.id : undefined);
      }

      const synced = await syncStripeSubscription(subscriptionId);
      const orgId = synced.organizationId;
      if (!orgId) {
        console.error(
          `[stripe-webhook] ${event.type} ${invoice.id} has no workspace - payment not recorded`,
        );
        return;
      }

      const status = event.type === "invoice.paid" ? "paid" : "failed";
      const providerPaidAt = invoice.status_transitions?.paid_at
        ? new Date(invoice.status_transitions.paid_at * 1000) : null;
      /*
        Paid: what was paid. Failed: what was asked for. A failed invoice's
        amount_paid is 0, not missing, so `amount_paid ?? amount_due` recorded
        every failed payment as €0.00 in Admin -> Payments (2026-11-20: a
        declined €89 Grow charge showed as "Failed €0.00").
      */
      const amountCents = status === "paid" ? (invoice.amount_paid ?? 0) : (invoice.amount_due ?? 0);
      if (invoice.id) {
        await db
          .insert(payments)
          .values({
            organizationId: orgId,
            provider: "stripe",
            externalId: invoice.id,
            amountCents,
            currency: invoice.currency ?? "eur",
            status,
            invoiceUrl: invoice.hosted_invoice_url ?? invoice.invoice_pdf ?? null,
            description: invoice.lines?.data?.[0]?.description ?? null,
            paidAt: providerPaidAt ?? new Date(),
            /*
              The subscription this invoice belongs to, as Stripe says. A
              refund that also cancels uses THIS, never "the newest
              subscription in the workspace".
            */
            providerSubscriptionId: subscriptionId,
            subscriptionId: synced.subscriptionRowId,
          })
          // A retry updates rather than duplicating; the unique index on
          // (provider, external_id) is the guard. A REFUNDED payment stays
          // refunded: a replayed invoice.paid flipping it back to "paid"
          // would let it be refunded a second time.
          .onConflictDoUpdate({
            target: [payments.provider, payments.externalId],
            set: {
              status,
              // A failed invoice later paid must use the actual paid amount/time,
              // not the earlier failure's amount_due/date. Replays keep the provider timestamp.
              // A failed retry states the amount asked for, which also corrects a row recorded as €0.00 before.
              amountCents,
              ...(status === "paid" ? {
                currency: invoice.currency ?? "eur",
                ...(providerPaidAt ? { paidAt: providerPaidAt } : {}),
              } : {}),
              providerSubscriptionId: subscriptionId,
              ...(synced.subscriptionRowId ? { subscriptionId: synced.subscriptionRowId } : {}),
              updatedAt: new Date(),
            },
            setWhere: ne(payments.status, "refunded"),
          });
      }

      /**
       * A referral converts on a PAID invoice for MONEY, never on an active
       * subscription. A trial start is a paid invoice for zero, and so is a
       * 100%-off period: convertReferral ignores both. It commits the reward
       * and its credit together and is idempotent; a failure is thrown so
       * this event is retried rather than the reward being lost.
       */
      if (event.type === "invoice.paid") {
        await convertReferral(orgId, invoice.amount_paid ?? 0);
        /*
          The win-back offer's credits (lib/billing/winback.ts): the first
          payment for money of a plan restarted with the win-back discount.
          Keyed by the person, so a retried or concurrent delivery adds them
          once; thrown on failure, so the event is retried.
        */
        await grantWinbackBonus({ provider: "stripe", providerSubscriptionId: subscriptionId, amountCents: invoice.amount_paid ?? 0 });
        /*
          The subscription's first payment for money goes to Google Analytics
          as a purchase (lib/conversions/conversions.ts): once, only for a
          payer who accepted the cookie banner, never thrown.
        */
        if (invoice.id) {
          await reportFirstPayment(db, {
            provider: "stripe",
            providerSubscriptionId: subscriptionId,
            externalId: invoice.id,
            amountCents: invoice.amount_paid ?? 0,
            currency: invoice.currency ?? "eur",
            paidAt: invoice.status_transitions?.paid_at ? new Date(invoice.status_transitions.paid_at * 1000) : null,
          });
          // The same first payment to Meta, as a Purchase (lib/conversions/meta-purchases.ts); never thrown.
          await reportMetaPurchase(db, {
            provider: "stripe",
            providerSubscriptionId: subscriptionId,
            externalId: invoice.id,
            amountCents: invoice.amount_paid ?? 0,
            currency: invoice.currency ?? "eur",
          });
        }
        /*
          The same moment, the subscription's first payment for money:
          "Welcome to your plan" (lib/email/lifecycle-triggers.ts). Counted
          from the payment just recorded, so a renewal never sends it.
          Imported on demand, like the partner program; never thrown.
        */
        await import("@/lib/email/lifecycle-triggers")
          .then(({ emailFirstPayment }) =>
            emailFirstPayment({ provider: "stripe", providerSubscriptionId: subscriptionId, amountCents: invoice.amount_paid ?? 0 }),
          )
          .catch((error) => console.error(`[stripe-webhook] plan-started email for ${subscriptionId} could not run`, error));
      }
      return;
    }

    default:
      // Unhandled types are recorded and acknowledged.
      return;
  }
}
