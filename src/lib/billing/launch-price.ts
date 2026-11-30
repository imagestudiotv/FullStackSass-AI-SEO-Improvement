import "server-only";

import { and, eq, notInArray, or, sql } from "drizzle-orm";

import { REPGET_CODE } from "@/lib/billing/repget-offer";
import { billingCheckouts, providerCache, subscriptions } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Whether this website's subscription, by card or PayPal, was started on the
 * REPGET launch price, which it keeps on every payment and through a plan
 * change (repget-subscription.ts offerForPlanChange, paypal/plan-changes.ts):
 * its checkout carried the offer.
 *
 * For the plan screen's prices only. What a change is billed at is decided
 * where the change is made.
 */
export async function onLaunchPrice(executor: Pick<Executor, "select">, websiteId: string): Promise<boolean> {
  const [row] = await executor
    .select({ id: billingCheckouts.id })
    .from(subscriptions)
    .innerJoin(
      billingCheckouts,
      or(
        and(
          eq(subscriptions.provider, "stripe"),
          eq(billingCheckouts.provider, "stripe"),
          eq(billingCheckouts.providerSubscriptionId, subscriptions.stripeSubscriptionId),
        ),
        and(
          eq(subscriptions.provider, "paypal"),
          eq(billingCheckouts.provider, "paypal"),
          eq(billingCheckouts.providerSubscriptionId, subscriptions.paypalSubscriptionId),
        ),
      ),
    )
    .where(
      and(eq(subscriptions.websiteId, websiteId), sql`${billingCheckouts.requestParams} ->> 'offer' = ${REPGET_CODE}`),
    )
    .limit(1);
  return Boolean(row);
}

/*
  What Stripe says of a card subscription's launch price, recorded by the
  webhook sync (stripe-events.ts syncStripeSubscription), so the plan screen
  knows it without asking Stripe while it renders (live test 2026-11-29: a
  subscription moved to Grow EUR 149 with LP40_GROW_M by hand in Stripe's
  dashboard, whose checkout never carried the offer, read "regular price").

    offer   its metadata says it took the offer (repget-subscription.ts
            OFFER_KEY): a plan change carries the new plan's coupon
            (offerForPlanChange), so it keeps the launch price as a REPGET
            checkout's subscription does.
    coupon  the LP40_* coupon on it now, however it got there. Its payments
            are at the launch price; without `offer` a plan change does not
            carry it (a promotion code's coupon is Stripe's to handle).

  Kept in provider_cache (no migration): one row per Stripe subscription
  with either, keyed by its id, without an expiry; removed when it has
  neither. A lost row only makes the screen read the checkout alone, as
  before, until the subscription's next event writes it again.
*/
const LAUNCH_PRICE_PROVIDER = "stripe";
const LAUNCH_PRICE_ENDPOINT = "subscription-launch-price";
const LAUNCH_PRICE_KEY = "stripe-launch-price:";

export type StripeLaunchPrice = { offer: boolean; coupon: string | null };

export async function recordStripeLaunchPrice(
  executor: Pick<Executor, "insert" | "delete">,
  stripeSubscriptionId: string,
  launch: StripeLaunchPrice,
): Promise<void> {
  const key = `${LAUNCH_PRICE_KEY}${stripeSubscriptionId}`;
  if (!launch.offer && !launch.coupon) {
    await executor.delete(providerCache).where(eq(providerCache.paramsHash, key));
    return;
  }
  const response = { offer: launch.offer, coupon: launch.coupon, seenAt: new Date().toISOString() };
  await executor
    .insert(providerCache)
    .values({ provider: LAUNCH_PRICE_PROVIDER, endpoint: LAUNCH_PRICE_ENDPOINT, paramsHash: key, response, expiresAt: null })
    .onConflictDoUpdate({ target: providerCache.paramsHash, set: { response, expiresAt: null, createdAt: new Date() } });
}

/** Statuses after which a subscription is not billed again. */
const ENDED = ["canceled", "incomplete_expired"];

/** The launch price recorded for this website's card subscription that has not ended, or null. */
async function recordedLaunchPrice(executor: Pick<Executor, "select">, websiteId: string): Promise<StripeLaunchPrice | null> {
  const [row] = await executor
    .select({ response: providerCache.response })
    .from(subscriptions)
    .innerJoin(
      providerCache,
      and(
        eq(providerCache.provider, LAUNCH_PRICE_PROVIDER),
        eq(providerCache.endpoint, LAUNCH_PRICE_ENDPOINT),
        sql`${providerCache.paramsHash} = ${LAUNCH_PRICE_KEY} || ${subscriptions.stripeSubscriptionId}`,
      ),
    )
    .where(
      and(
        eq(subscriptions.websiteId, websiteId),
        eq(subscriptions.provider, "stripe"),
        notInArray(subscriptions.status, ENDED),
      ),
    )
    .limit(1);
  const response = row?.response as Partial<StripeLaunchPrice> | null | undefined;
  if (!response) return null;
  return { offer: response.offer === true, coupon: typeof response.coupon === "string" ? response.coupon : null };
}

/**
 * The website's launch price, for the plan screen.
 *   kept  a plan change keeps it: its checkout carried the offer, or Stripe
 *         says the subscription took it (metadata).
 *   own   its own payments are at it: `kept`, or an LP40_* coupon is on the
 *         subscription, however it got there.
 */
export async function launchPriceOf(
  executor: Pick<Executor, "select">,
  websiteId: string,
): Promise<{ kept: boolean; own: boolean }> {
  const [checkout, recorded] = await Promise.all([onLaunchPrice(executor, websiteId), recordedLaunchPrice(executor, websiteId)]);
  const kept = checkout || Boolean(recorded?.offer);
  return { kept, own: kept || Boolean(recorded?.coupon) };
}

/** Whether Stripe's subscription took the offer (metadata), as recorded: for hasLaunchPrice (repget-subscription.ts). */
export function launchPriceRecordedSql(stripeSubscriptionId: typeof subscriptions.stripeSubscriptionId) {
  return sql`exists (select 1 from ${providerCache} where ${providerCache.provider} = ${LAUNCH_PRICE_PROVIDER} and ${providerCache.endpoint} = ${LAUNCH_PRICE_ENDPOINT} and ${providerCache.paramsHash} = ${LAUNCH_PRICE_KEY} || ${stripeSubscriptionId} and (${providerCache.response} ->> 'offer') = 'true')`;
}
