import { cache } from "react";
import { and, asc, desc, eq, isNull, or } from "drizzle-orm";

import { db, isDatabaseConfigured } from "@/lib/db";
import {
  billingCustomers,
  payments,
  plans,
  subscriptions,
  websites,
} from "@/lib/db/schema";
import { formatPrice, type CurrentSubscription, type PlanRow, type WebsiteSubscription } from "@/lib/billing-shared";
import { TRIAL_DAYS } from "@/lib/plans/features";
import { isRetiredFromSale } from "@/lib/plans/free-plan";

/**
 * Server-side billing queries.
 *
 * Types and pure formatting live in lib/billing-shared.ts so the client bundle
 * can use them without importing the database driver.
 */

export * from "@/lib/billing-shared";

/**
 * What a new customer starts at, for marketing copy: the cheapest active
 * MONTHLY plan, formatted as the pricing page shows it, and the days of the
 * free trial a new account gets (TRIAL_DAYS). Null price when no monthly plan
 * is on sale.
 *
 * Read from the plans table rather than written into the copy: the audit
 * page said "Plans start at EUR 1 for the first month" long after that offer
 * ended (client, 2026-10-01).
 */
export async function startingOffer(): Promise<{ price: string | null; trialDays: number }> {
  const monthly = (await listPlans()).filter((plan) => plan.interval === "month" && plan.priceCents > 0);
  const cheapest = monthly.reduce<PlanRow | null>((low, plan) => (!low || plan.priceCents < low.priceCents ? plan : low), null);
  return { price: cheapest ? formatPrice(cheapest.priceCents, cheapest.currency) : null, trialDays: TRIAL_DAYS };
}

/**
 * The plans ON SALE, cheapest first: active rows, without the tiers retired
 * from sale (lib/plans/free-plan.ts RETIRED_FROM_SALE_TIERS - Launch, which
 * the Free plan replaces on 2026-11-19). Every surface a customer chooses a
 * plan from reads this, so Launch leaves them all at once; its rows stay
 * active, so its subscribers keep their plan, price, limits and renewals,
 * and the webhooks still map their price ids. Checkout refuses a retired
 * tier as a new purchase (lib/stripe/actions.ts, lib/paypal/actions.ts).
 */
export async function listPlans(): Promise<PlanRow[]> {
  const rows = await db
    .select()
    .from(plans)
    .where(eq(plans.isActive, true))
    .orderBy(asc(plans.sortOrder), asc(plans.priceCents));
  return rows.filter((plan) => !isRetiredFromSale(plan.tier));
}

/**
 * listPlans() for a page BUILT AHEAD of time and refreshed in the background
 * - the homepages (client's launch review, 2026-10-03: mobile PageSpeed).
 *
 * Such a page reads its prices while the site is being built, and that build
 * does not always have a database, so the two cases are kept apart:
 *
 *  - NO DATABASE CONFIGURED (CI, a fresh clone): there is nothing to read,
 *    and failing would break builds that are never deployed. The page is
 *    built without prices instead.
 *  - A DATABASE THAT FAILS: the error is thrown, never swallowed. During a
 *    real deploy that fails the build loudly, and Vercel keeps the previous
 *    deployment live. During a background refresh Next keeps serving the last
 *    good page and retries on a later request. Either way a homepage with its
 *    prices missing is never published because of a database blip.
 */
export async function listPlansForPrebuiltPage(): Promise<PlanRow[]> {
  if (!isDatabaseConfigured()) return [];
  return listPlans();
}

/**
 * Every website in a workspace with the plan paying for it.
 *
 * Each website is billed separately, so "the subscription" is no longer a
 * single thing: a customer with three sites has three plans, three renewal
 * dates and three invoices. Websites with no subscription are included with a
 * null plan — an unpaid site is the case the billing page most needs to show,
 * since it is the one that cannot generate anything.
 */
export async function listWebsiteSubscriptions(
  orgId: string,
): Promise<WebsiteSubscription[]> {
  const [rows, [customer]] = await Promise.all([
    db
      .select({
        websiteId: websites.id,
        domain: websites.domain,
        status: subscriptions.status,
        planId: subscriptions.planId,
        planName: plans.name,
        tier: plans.tier,
        interval: plans.interval,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
        cancelAt: subscriptions.cancelAt,
        provider: subscriptions.provider,
      })
      .from(websites)
      // Left join: a website with no plan still belongs on this page.
      .leftJoin(subscriptions, eq(subscriptions.websiteId, websites.id))
      .leftJoin(plans, eq(subscriptions.planId, plans.id))
      .where(eq(websites.organizationId, orgId))
      .orderBy(asc(websites.createdAt)),
    /*
      One customer for the whole workspace, not one per site: Stripe's
      customer is the payer, and the portal it opens shows every subscription
      they hold. Read once here rather than joined onto each row.
    */
    db
      .select({ stripeCustomerId: billingCustomers.stripeCustomerId })
      .from(billingCustomers)
      .where(eq(billingCustomers.organizationId, orgId))
      .limit(1),
  ]);

  return rows.map((row) => ({
    websiteId: row.websiteId,
    domain: row.domain,
    /** No subscription row reads as inactive, which is what it means. */
    status: row.status ?? "inactive",
    planId: row.planId,
    planName: row.planName,
    tier: row.tier,
    interval: row.interval,
    currentPeriodEnd: row.currentPeriodEnd,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd ?? false,
    cancelAt: row.cancelAt ?? null,
    stripeCustomerId: customer?.stripeCustomerId ?? null,
    // Whether the Stripe portal can be opened for this workspace.
    hasCustomer: Boolean(customer?.stripeCustomerId),
    provider: row.provider ?? "stripe",
  }));
}

/**
 * Deduplicated per request. The app layout reads it for the chat widget and
 * getOnboardingState reads it again on the same render, so without this the
 * join below ran twice on every signed-in page.
 */
export const getSubscription = cache(async function getSubscription(
  orgId: string,
): Promise<CurrentSubscription | null> {
  const [[row], [customer]] = await Promise.all([
    db
      .select({
        status: subscriptions.status,
        planId: subscriptions.planId,
        planName: plans.name,
        tier: plans.tier,
        interval: plans.interval,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
        cancelAt: subscriptions.cancelAt,
        provider: subscriptions.provider,
      })
      .from(subscriptions)
      .leftJoin(plans, eq(subscriptions.planId, plans.id))
      .where(eq(subscriptions.organizationId, orgId))
      /*
        A workspace can have several subscriptions — one per website — and
        this returns ONE, so which one matters. A row carrying a plan comes
        first, then the newest: an unpaid or cancelled site must never be the
        row that decides whether the whole workspace is entitled.
      */
      .orderBy(desc(subscriptions.planId), desc(subscriptions.createdAt))
      .limit(1),
    /*
      The Stripe customer is org-wide and lives in its own table, so it exists
      as soon as someone reaches checkout — before any subscription row does.
      Read separately rather than joined: there may be no subscription at all,
      and "can this person open the billing portal" is a different question
      from "what are they paying for".
    */
    db
      .select({ stripeCustomerId: billingCustomers.stripeCustomerId })
      .from(billingCustomers)
      .where(eq(billingCustomers.organizationId, orgId))
      .limit(1),
  ]);

  if (!row) return null;

  return {
    status: row.status,
    planId: row.planId,
    planName: row.planName,
    tier: row.tier,
    interval: row.interval,
    currentPeriodEnd: row.currentPeriodEnd,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    cancelAt: row.cancelAt,
    hasCustomer: Boolean(customer?.stripeCustomerId),
    provider: row.provider,
  };
});

export type PaymentRow = {
  id: string;
  provider: string;
  amountCents: number;
  currency: string;
  status: string;
  invoiceUrl: string | null;
  description: string | null;
  paidAt: Date;
  /**
   * The plan of the subscription the payment belongs to ("Grow", without
   * "(Annual)") and its period, so the history line is written in the page's
   * language (payments-panel.tsx paymentLine). Null for a payment of no
   * subscription, or one on a plan row that is gone: `description` is shown.
   */
  planName?: string | null;
  planInterval?: string | null;
};

/**
 * Subscription payments for an organization, newest first.
 *
 * Recorded by the webhooks as money moves, so this is a record of what
 * actually happened rather than a reconstruction. Stripe's hosted invoice is
 * linked when the event carried one; PayPal sends no such URL, so those rows
 * show the amount and date alone — which is still more than a PayPal
 * subscriber had before, which was nothing.
 */
export async function listPayments(orgId: string): Promise<PaymentRow[]> {
  const rows = await db
    .select({
      id: payments.id,
      provider: payments.provider,
      amountCents: payments.amountCents,
      currency: payments.currency,
      status: payments.status,
      invoiceUrl: payments.invoiceUrl,
      description: payments.description,
      paidAt: payments.paidAt,
      planName: plans.name,
      planInterval: plans.interval,
    })
    .from(payments)
    /*
      The plan, from OUR records: Stripe's own invoice line is in the language
      of the customer's Stripe account ("1 × Grow (a €99.00/mese)" on an
      English page, live test 2026-11-29). The subscription's plan now: a plan
      changed since names the new one. Rows recorded before subscription_id
      was kept are matched by the provider's subscription id.
    */
    .leftJoin(
      subscriptions,
      and(
        eq(subscriptions.organizationId, payments.organizationId),
        or(
          eq(subscriptions.id, payments.subscriptionId),
          and(
            isNull(payments.subscriptionId),
            or(
              and(eq(payments.provider, "stripe"), eq(subscriptions.stripeSubscriptionId, payments.providerSubscriptionId)),
              and(eq(payments.provider, "paypal"), eq(subscriptions.paypalSubscriptionId, payments.providerSubscriptionId)),
            ),
          ),
        ),
      ),
    )
    .leftJoin(plans, eq(plans.id, subscriptions.planId))
    .where(eq(payments.organizationId, orgId))
    .orderBy(desc(payments.paidAt))
    // A year of monthly invoices plus retries; more than this belongs in the
    // processor's own dashboard rather than a panel on a billing page.
    .limit(24);
  // "Grow (Annual)" is Grow: the period is said beside it (as toPickerPlan does).
  return rows.map((row) => ({ ...row, planName: row.planName ? row.planName.replace(/\s*\(Annual\)\s*$/i, "") : null }));
}
