import "server-only";

import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";

import { adminEmails } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { clubMemberships, clubProfiles, clubPurchases } from "@/lib/db/schema";
import type { Database, Executor } from "@/lib/db/types";
import { emailButton, emailLayout, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/site-url";

import { syncDofollow } from "./dofollow";
import { notify } from "./notifications";
import { CLUB_PRODUCTS, formatEuro, isClubProductId, MEMBERSHIP_GRACE_DAYS, type ClubProductId } from "./pay-config";
import { LIVE_MEMBERSHIP_STATUSES } from "./pro-rules";
import { grantProAllowance, grantPromoCredits } from "./promo-credits";
import { startPromotion } from "./promotions";

/**
 * Granting what a Network purchase bought (docs/network.md, "Payments").
 * Called ONLY with a payment the server has verified: the Stripe webhook
 * (signature checked, lib/billing/stripe-events.ts), the PayPal settle
 * (captured and COMPLETED for exactly our amount, lib/paypal/orders.ts), or
 * a promo-credit spend in the same transaction (purchases.ts). Never from a
 * success redirect.
 *
 * IDEMPOTENT. The purchase row is locked (select ... for update) and moves
 * pending -> paid in the SAME transaction as its grant (credits, promotion,
 * membership, dofollow), so a replayed or concurrent webhook finds it paid
 * and grants nothing; a crash rolls both back and the provider's retry
 * starts clean. Emails and the dofollow re-sync come after commit and
 * cannot undo the grant.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type PaymentFacts = {
  provider: "stripe" | "paypal" | "credits";
  /** Stripe Checkout session id, or our paypal_orders row id; null for credits. */
  reference: string | null;
  /** What the provider charged (null: unknown / credits). */
  amountCents: number | null;
  currency: string | null;
  /** A card subscription (Pro, yearly dofollow): Stripe's state of it now. */
  subscription?: StripeSubscriptionFacts | null;
};

export type StripeSubscriptionFacts = {
  id: string;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
};

export type FulfilResult = { granted: boolean; reason?: "not_found" | "already" | "no_profile" | "mismatch"; purchaseId: string };

type PurchaseRow = typeof clubPurchases.$inferSelect;

function addInterval(from: Date, interval: "month" | "year"): Date {
  const next = new Date(from.getTime());
  if (interval === "month") next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

/**
 * The prepaid (PayPal) interval: from the end of this profile's latest
 * running membership of the product (so paying again extends it), or now.
 */
async function prepaidEnd(tx: Executor, profileId: string, product: "pro" | "dofollow", interval: "month" | "year", now: Date): Promise<Date> {
  return addInterval(await prepaidStart(tx, profileId, product, now), interval);
}

/** Where a prepaid period starts: the end of the latest running membership of the product, or now. */
async function prepaidStart(tx: Executor, profileId: string, product: "pro" | "dofollow", now: Date): Promise<Date> {
  const [latest] = await tx
    .select({ end: clubMemberships.currentPeriodEnd })
    .from(clubMemberships)
    .where(
      and(
        eq(clubMemberships.profileId, profileId),
        eq(clubMemberships.product, product),
        inArray(clubMemberships.status, [...LIVE_MEMBERSHIP_STATUSES]),
        gt(clubMemberships.currentPeriodEnd, now),
      ),
    )
    .orderBy(desc(clubMemberships.currentPeriodEnd))
    .limit(1);
  return latest?.end && latest.end > now ? latest.end : now;
}

/**
 * Free Network Pro days from an engagement reward (lib/club/reward-grants.ts,
 * "5 validated referrals = 7 days of Pro"), inside the caller's transaction:
 * a membership (provider "reward", status active, cancel_at_period_end so it
 * never renews or shows a renewal) from the end of the profile's running Pro
 * (or now) for `days`. One per reward purchase row (unique purchase_id).
 */
export async function grantRewardMembership(
  tx: Executor,
  input: { profileId: string; organizationId: string | null; purchaseId: string; days: number },
  now: Date = new Date(),
): Promise<Date> {
  const start = await prepaidStart(tx, input.profileId, "pro", now);
  const end = new Date(start.getTime() + input.days * DAY_MS);
  await tx
    .insert(clubMemberships)
    .values({
      profileId: input.profileId,
      organizationId: input.organizationId,
      product: "pro",
      interval: "month",
      provider: "reward",
      status: "active",
      purchaseId: input.purchaseId,
      currentPeriodEnd: end,
      cancelAtPeriodEnd: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();
  return end;
}

/** The bought dofollow lasts to the period end plus the grace; it never shortens an end already granted. */
async function extendPurchasedDofollow(tx: Executor, profileId: string, periodEnd: Date | null): Promise<void> {
  if (!periodEnd) return;
  const until = new Date(periodEnd.getTime() + MEMBERSHIP_GRACE_DAYS * DAY_MS);
  const [row] = await tx.select({ until: clubProfiles.purchasedDofollowUntil }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
  if (row?.until && row.until.getTime() >= until.getTime()) return;
  await tx.update(clubProfiles).set({ purchasedDofollowUntil: until }).where(eq(clubProfiles.id, profileId));
}

/** Writes the grant of a purchase, inside the caller's transaction. The caller has locked the row and checked it is pending. */
async function applyGrant(tx: Executor, purchase: PurchaseRow, payment: PaymentFacts, now: Date): Promise<void> {
  const productId = purchase.product as ClubProductId;
  const product = CLUB_PRODUCTS[productId];
  const profileId = purchase.profileId!;
  switch (product.kind) {
    case "dofollow": {
      if (productId === "dofollow_forever") {
        await tx.update(clubProfiles).set({ purchasedDofollowForever: true }).where(eq(clubProfiles.id, profileId));
        return;
      }
      const end = await writeMembership(tx, purchase, "dofollow", payment, now);
      await extendPurchasedDofollow(tx, profileId, end);
      return;
    }
    case "pro":
      await writeMembership(tx, purchase, "pro", payment, now);
      return;
    case "credits":
      await grantPromoCredits(
        { profileId, amount: product.credits ?? 0, kind: "purchase", reason: `Bought ${product.credits} promo credits`, idempotencyKey: `purchase:${purchase.id}`, purchaseId: purchase.id },
        tx,
      );
      return;
    case "promotion":
      await startPromotion(tx, { purchaseId: purchase.id, profileId, product: productId, postId: purchase.details?.postId ?? null }, now);
      return;
    case "request":
      await tx.update(clubPurchases).set({ requestStatus: "new" }).where(eq(clubPurchases.id, purchase.id));
      return;
    case "showcase":
      // Unlocked by the paid purchase itself (lib/club/showcase.ts).
      return;
  }
}

/** The membership a Pro / yearly-dofollow purchase starts. Returns its period end. */
async function writeMembership(tx: Executor, purchase: PurchaseRow, product: "pro" | "dofollow", payment: PaymentFacts, now: Date): Promise<Date | null> {
  const interval = CLUB_PRODUCTS[purchase.product as ClubProductId].interval ?? "year";
  const profileId = purchase.profileId!;
  if (payment.provider === "stripe" && payment.subscription) {
    const sub = payment.subscription;
    await tx
      .insert(clubMemberships)
      .values({
        profileId,
        organizationId: purchase.organizationId,
        product,
        interval,
        provider: "stripe",
        status: sub.status,
        stripeSubscriptionId: sub.id,
        purchaseId: purchase.id,
        currentPeriodEnd: sub.currentPeriodEnd,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
        canceledAt: sub.canceledAt,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: clubMemberships.stripeSubscriptionId,
        targetWhere: sql`${clubMemberships.stripeSubscriptionId} is not null`,
        set: { status: sub.status, currentPeriodEnd: sub.currentPeriodEnd, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, canceledAt: sub.canceledAt, updatedAt: now },
      });
    return sub.currentPeriodEnd;
  }
  const end = await prepaidEnd(tx, profileId, product, interval, now);
  await tx
    .insert(clubMemberships)
    .values({ profileId, organizationId: purchase.organizationId, product, interval, provider: "paypal", status: "active", purchaseId: purchase.id, currentPeriodEnd: end, createdAt: now, updatedAt: now })
    .onConflictDoNothing();
  return end;
}

/**
 * Marks a purchase paid and grants it, once. `executor` must be the app
 * database (or a test one): this opens its own transaction - except for a
 * credit purchase, whose caller passes its transaction through
 * fulfilInTransaction.
 */
export async function fulfilClubPurchase(purchaseId: string, payment: PaymentFacts, database: Database = db, now: Date = new Date()): Promise<FulfilResult> {
  const result = await database.transaction((tx) => fulfilInTransaction(tx, purchaseId, payment, now));
  if (result.granted) await afterGrant(purchaseId, database);
  return result;
}

/** The transactional half of fulfilClubPurchase (a credit purchase calls it inside its spend's transaction). */
export async function fulfilInTransaction(tx: Executor, purchaseId: string, payment: PaymentFacts, now: Date = new Date()): Promise<FulfilResult> {
  const [purchase] = await tx.select().from(clubPurchases).where(eq(clubPurchases.id, purchaseId)).for("update");
  if (!purchase) {
    console.error(`[club-pay] a ${payment.provider} payment (${payment.reference}) names no purchase ${purchaseId} - NOT granted; review`);
    return { granted: false, reason: "not_found", purchaseId };
  }
  if (purchase.status === "paid") return { granted: false, reason: "already", purchaseId };
  if (!isClubProductId(purchase.product)) {
    console.error(`[club-pay] purchase ${purchaseId} has an unknown product ${purchase.product} - NOT granted; review`);
    return { granted: false, reason: "mismatch", purchaseId };
  }
  // The payment must be the one this purchase started.
  if (payment.provider !== purchase.provider) {
    console.error(`[club-pay] purchase ${purchaseId} was started with ${purchase.provider}, paid with ${payment.provider} - NOT granted; review`);
    return { granted: false, reason: "mismatch", purchaseId };
  }
  if (payment.provider === "stripe" && purchase.stripeSessionId && purchase.stripeSessionId !== payment.reference) {
    console.error(`[club-pay] purchase ${purchaseId}: session ${payment.reference} is not its checkout ${purchase.stripeSessionId} - NOT granted; review`);
    return { granted: false, reason: "mismatch", purchaseId };
  }
  if (payment.provider === "paypal" && purchase.paypalOrderId && purchase.paypalOrderId !== payment.reference) {
    console.error(`[club-pay] purchase ${purchaseId}: PayPal order ${payment.reference} is not its order ${purchase.paypalOrderId} - NOT granted; review`);
    return { granted: false, reason: "mismatch", purchaseId };
  }
  if (!purchase.profileId) {
    console.error(`[club-pay] purchase ${purchaseId} was paid but its profile no longer exists - NOT granted; refund by hand`);
    return { granted: false, reason: "no_profile", purchaseId };
  }
  if (payment.amountCents !== null && payment.amountCents !== purchase.amountCents) {
    // The price id's amount differs from pay-config (an owner set it differently): granted, logged for a look.
    console.error(`[club-pay] purchase ${purchaseId} (${purchase.product}) charged ${payment.amountCents}, expected ${purchase.amountCents}`);
  }
  await applyGrant(tx, purchase, payment, now);
  await tx
    .update(clubPurchases)
    .set({
      status: "paid",
      paidAt: now,
      ...(payment.amountCents !== null ? { amountCents: payment.amountCents } : {}),
      ...(payment.currency ? { currency: payment.currency.toLowerCase() } : {}),
      ...(payment.provider === "stripe" && payment.reference ? { stripeSessionId: payment.reference } : {}),
      ...(payment.subscription ? { stripeSubscriptionId: payment.subscription.id } : {}),
      updatedAt: now,
    })
    .where(eq(clubPurchases.id, purchaseId));
  return { granted: true, purchaseId };
}

/** After commit: the link state, Pro's first allowance, the administrators' email for a manual request. Never throws. */
export async function afterGrant(purchaseId: string, database: Database = db): Promise<void> {
  try {
    const [purchase] = await database.select().from(clubPurchases).where(eq(clubPurchases.id, purchaseId)).limit(1);
    if (!purchase?.profileId || !isClubProductId(purchase.product)) return;
    const product = CLUB_PRODUCTS[purchase.product];
    if (product.kind === "dofollow") await syncDofollow([purchase.profileId], database);
    if (product.kind === "pro") await grantProAllowance(purchase.profileId, database);
    if (product.kind === "request") await emailRequestToAdmins(purchase, database);
    // The design's "Welcome to Network Pro" and "Campaign created" notifications, once per purchase.
    if (product.kind === "pro") await notify({ profileId: purchase.profileId, kind: "pro_activated", dedupeKey: `pro:${purchase.id}` }, database);
    if (product.kind === "promotion" || product.kind === "request") {
      await notify({ profileId: purchase.profileId, kind: "campaign_created", data: { product: purchase.product }, dedupeKey: `campaign:${purchase.id}` }, database);
    }
  } catch (error) {
    console.error(`[club-pay] purchase ${purchaseId} granted; the follow-up failed`, error);
  }
}

/** A paid sponsored-article / newsletter request: the administrators handle it by hand (Admin -> Growth Club). */
async function emailRequestToAdmins(purchase: PurchaseRow, database: Database): Promise<void> {
  const to = adminEmails();
  const request = purchase.details?.request;
  if (to.length === 0 || !request) return;
  const [profile] = purchase.profileId
    ? await database.select({ handle: clubProfiles.handle, businessName: clubProfiles.businessName }).from(clubProfiles).where(eq(clubProfiles.id, purchase.profileId)).limit(1)
    : [];
  const what = purchase.product === "sponsored_article" ? "sponsored blog article" : "Newsletter Spotlight";
  const paid = purchase.provider === "credits" ? `${purchase.creditsPaid} promo credits` : formatEuro(purchase.amountCents, "en");
  const review = `${siteUrl()}/admin/growth-club#requests`;
  const lines = [
    `${profile ? `${profile.businessName} (@${profile.handle})` : "A member"} paid ${paid} for a ${what}.`,
    `Contact: ${request.email}`,
    `Website: ${request.website}`,
    `What they would like: ${request.message}`,
  ];
  const html = emailLayout({
    heading: `New ${what} request`,
    preheader: lines[0],
    body: [...lines.map((line) => emailText(escapeHtml(line))), emailButton(review, "Open the requests")].join(""),
  });
  for (const address of to) {
    try {
      await sendEmail({ to: address, subject: `Network: paid ${what} request`, html, text: [...lines, `Requests: ${review}`].join("\n\n"), replyTo: request.email });
    } catch (error) {
      console.error("[club-pay] request email failed", error);
    }
  }
}

/**
 * A card subscription changed (customer.subscription.*, invoice.*): its
 * membership follows Stripe's state now; a yearly dofollow's purchased end
 * follows a renewal. Only an existing membership is updated - the checkout's
 * completion creates it - so events arriving first change nothing.
 */
export async function syncClubMembership(sub: StripeSubscriptionFacts, database: Database = db, now: Date = new Date()): Promise<boolean> {
  const updated = await database
    .update(clubMemberships)
    .set({ status: sub.status, currentPeriodEnd: sub.currentPeriodEnd, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, canceledAt: sub.canceledAt, updatedAt: now })
    .where(eq(clubMemberships.stripeSubscriptionId, sub.id))
    .returning({ profileId: clubMemberships.profileId, product: clubMemberships.product });
  const row = updated[0];
  if (!row) return false;
  if (row.product === "dofollow" && LIVE_MEMBERSHIP_STATUSES.includes(sub.status)) {
    await extendPurchasedDofollow(database, row.profileId, sub.currentPeriodEnd);
    await syncDofollow([row.profileId], database);
  }
  return true;
}

/** Whether a Stripe subscription is one of the Network's (a membership row, or a purchase that started it). */
export async function isClubSubscription(subscriptionId: string, database: Database = db): Promise<boolean> {
  const [row] = await database.select({ id: clubMemberships.id }).from(clubMemberships).where(eq(clubMemberships.stripeSubscriptionId, subscriptionId)).limit(1);
  if (row) return true;
  const [purchase] = await database.select({ id: clubPurchases.id }).from(clubPurchases).where(eq(clubPurchases.stripeSubscriptionId, subscriptionId)).limit(1);
  return Boolean(purchase);
}

/** A delayed card payment failed, or a checkout was abandoned: the purchase is failed; nothing was granted. */
export async function failClubPurchase(purchaseId: string, database: Database = db): Promise<void> {
  await database
    .update(clubPurchases)
    .set({ status: "failed", updatedAt: new Date() })
    .where(and(eq(clubPurchases.id, purchaseId), eq(clubPurchases.status, "pending")));
}
