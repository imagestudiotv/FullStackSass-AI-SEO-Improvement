import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPosts, clubProfiles, clubPromoLedger, clubPurchases, type ClubPurchaseDetails } from "@/lib/db/schema";
import type { Database, Executor } from "@/lib/db/types";

import { afterGrant, fulfilInTransaction } from "./fulfil";
import { canActAs } from "./ownership";
import {
  CLUB_PRODUCTS,
  creditsPrice,
  CREDITS_PATH,
  LINK_BOOST_PATH,
  PRO_PATH,
  PROMOTE_PATH,
  REQUEST_MESSAGE_MAX,
  SHOWCASE_PATH,
  type ClubProductId,
} from "./pay-config";
import { proState } from "./pro";
import { spendPromoCredits } from "./promo-credits";

/**
 * Starting a Network purchase (docs/network.md, "Payments"): who may buy
 * what for which profile, the pending purchase row, and paying with promo
 * credits. The card and PayPal checkouts themselves are in pay-actions.ts;
 * the grant is fulfil.ts, from the verified payment only.
 */

export type PurchaseError =
  | "no_profile"
  | "team"
  | "hidden"
  | "already_pro"
  | "already_dofollow"
  | "needs_pro"
  | "post"
  | "request"
  | "unavailable"
  | "credits";

export type RequestInput = { email: string; website: string; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The request form's answers, cleaned; null when not acceptable. */
export function cleanRequest(input: Partial<RequestInput> | null | undefined): RequestInput | null {
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 254);
  const message = String(input?.message ?? "").replace(/\r\n/g, "\n").trim();
  let website = String(input?.website ?? "").trim();
  if (!EMAIL.test(email) || !message || message.length > REQUEST_MESSAGE_MAX) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(website) ? website : `https://${website}`);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname.includes(".") || url.username || url.password) return null;
    website = url.href;
  } catch {
    return null;
  }
  return { email, website, message };
}

/** Where a purchase sends its buyer back (with ?id= the profile). */
export function returnPathFor(product: ClubProductId, profileId: string): string {
  const kind = CLUB_PRODUCTS[product].kind;
  const base =
    kind === "pro" ? PRO_PATH : kind === "credits" ? CREDITS_PATH : kind === "dofollow" ? LINK_BOOST_PATH : kind === "showcase" ? SHOWCASE_PATH : PROMOTE_PATH;
  return `${base}?id=${encodeURIComponent(profileId)}`;
}

export type PurchaseTarget = { profileId: string; organizationId: string; businessName: string };

/**
 * Whether this account may buy this product for this profile now, and for
 * what: the checks every way of paying shares. Returns the details to store.
 */
export async function checkPurchase(
  input: { userId: string; profileId: string; product: ClubProductId; postId?: string | null; request?: Partial<RequestInput> | null; joining?: boolean },
  executor: Executor = db,
  now: Date = new Date(),
): Promise<{ ok: true; target: PurchaseTarget; details: ClubPurchaseDetails } | { ok: false; error: PurchaseError }> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const [profile] = await executor
    .select({
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      organizationId: clubProfiles.organizationId,
      websiteId: clubProfiles.websiteId,
      blogProfileId: clubProfiles.blogProfileId,
      businessName: clubProfiles.businessName,
      visibility: clubProfiles.visibility,
      dofollowSource: clubProfiles.dofollowSource,
      purchasedForever: clubProfiles.purchasedDofollowForever,
    })
    .from(clubProfiles)
    .where(eq(clubProfiles.id, input.profileId))
    .limit(1);
  if (!profile) return { ok: false, error: "no_profile" };
  // RepGet's own profiles have every Pro feature and no workspace to bill.
  if (profile.blogProfileId || !profile.organizationId) return { ok: false, error: "team" };
  const product = CLUB_PRODUCTS[input.product];
  const details: ClubPurchaseDetails = { returnPath: returnPathFor(input.product, profile.id) };
  switch (product.kind) {
    case "pro": {
      const state = await proState(profile.id, executor, now);
      if (state.pro) return { ok: false, error: "already_pro" };
      // Bought while joining (onboarding/plan): back to the sign-up's last step, the profile review.
      if (input.joining && profile.websiteId) details.returnPath = `/onboarding/profile?site=${encodeURIComponent(profile.websiteId)}`;
      break;
    }
    case "dofollow":
      if (profile.dofollowSource === "plan" || profile.purchasedForever) return { ok: false, error: "already_dofollow" };
      break;
    case "showcase": {
      // Any owner may buy it (the design: EUR 4.99 once, "separate from the existing Network Pro subscription").
      if (await showcaseUnlocked(profile.id, executor)) return { ok: false, error: "unavailable" };
      // Back to the profile's Products & services tab (the design's confirm-showcase).
      details.returnPath = `/@${profile.handle}?tab=services`;
      break;
    }
    case "promotion": {
      if (profile.visibility !== "visible") return { ok: false, error: "hidden" };
      if (product.target === "post") {
        const [post] = input.postId
          ? await executor
              .select({ id: clubPosts.id })
              .from(clubPosts)
              .where(and(eq(clubPosts.id, input.postId), eq(clubPosts.profileId, profile.id), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt)))
              .limit(1)
          : [];
        if (!post) return { ok: false, error: "post" };
        details.postId = post.id;
      }
      break;
    }
    case "request": {
      const request = cleanRequest(input.request);
      if (!request) return { ok: false, error: "request" };
      details.request = request;
      break;
    }
    case "credits":
      break;
  }
  return { ok: true, target: { profileId: profile.id, organizationId: profile.organizationId, businessName: profile.businessName }, details };
}

/** The pending row a card or PayPal payment is started for. */
export async function createPendingPurchase(
  input: { product: ClubProductId; provider: "stripe" | "paypal"; target: PurchaseTarget; userId: string; details: ClubPurchaseDetails },
  executor: Executor = db,
): Promise<string> {
  const [row] = await executor
    .insert(clubPurchases)
    .values({
      profileId: input.target.profileId,
      organizationId: input.target.organizationId,
      userId: input.userId,
      product: input.product,
      provider: input.provider,
      status: "pending",
      amountCents: CLUB_PRODUCTS[input.product].cents,
      currency: "eur",
      details: input.details,
    })
    .returning({ id: clubPurchases.id });
  return row.id;
}

class AlreadyBought extends Error {}

class NotEnoughCredits extends Error {
  constructor(readonly price: number, readonly balance: number) {
    super("not enough promo credits");
  }
}

/**
 * Buys a product with promo credits: the purchase, the spend and the grant
 * commit in ONE transaction (the spend's lock keeps the wallet >= 0), or
 * none of them. `key` makes a double click one purchase.
 */
export async function buyWithPromoCredits(
  input: { userId: string; profileId: string; product: ClubProductId; key: string; postId?: string | null; request?: Partial<RequestInput> | null },
  database: Database = db,
  now: Date = new Date(),
): Promise<{ ok: true; purchaseId: string } | { ok: false; error: PurchaseError; price?: number; balance?: number }> {
  const product = CLUB_PRODUCTS[input.product];
  if (!product.payableWithCredits) return { ok: false, error: "unavailable" };
  const checked = await checkPurchase(input, database, now);
  if (!checked.ok) return checked;
  const price = creditsPrice(input.product);
  const spendKey = `credits-buy:${input.profileId}:${input.key}`.slice(0, 200);
  try {
    const purchaseId = await database.transaction(async (tx) => {
      const [row] = await tx
        .insert(clubPurchases)
        .values({
          profileId: checked.target.profileId,
          organizationId: checked.target.organizationId,
          userId: input.userId,
          product: input.product,
          provider: "credits",
          status: "pending",
          amountCents: 0,
          creditsPaid: price,
          currency: "eur",
          details: checked.details,
        })
        .returning({ id: clubPurchases.id });
      const spent = await spendPromoCredits(tx, { profileId: checked.target.profileId, amount: price, idempotencyKey: spendKey, reason: product.id, purchaseId: row.id });
      if (!spent.ok) throw new NotEnoughCredits(spent.price, spent.balance);
      // The same key already spent (a double click): this second purchase must not exist; the first one stands.
      if (!spent.spent) throw new AlreadyBought();
      const fulfilled = await fulfilInTransaction(tx, row.id, { provider: "credits", reference: null, amountCents: null, currency: null }, now);
      // Never credits taken for nothing: anything but a grant rolls the spend back.
      if (!fulfilled.granted) throw new Error(`[club-pay] credit purchase ${row.id} could not be granted (${fulfilled.reason})`);
      return row.id;
    });
    await afterGrant(purchaseId, database);
    return { ok: true, purchaseId };
  } catch (error) {
    if (error instanceof NotEnoughCredits) return { ok: false, error: "credits", price: error.price, balance: error.balance };
    if (error instanceof AlreadyBought) {
      const [first] = await database
        .select({ purchaseId: clubPromoLedger.purchaseId })
        .from(clubPromoLedger)
        .where(eq(clubPromoLedger.idempotencyKey, spendKey))
        .limit(1);
      return first?.purchaseId ? { ok: true, purchaseId: first.purchaseId } : { ok: false, error: "unavailable" };
    }
    throw error;
  }
}

/** The showcase was bought for this profile (a paid "showcase" purchase). */
export async function showcaseUnlocked(profileId: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: clubPurchases.id })
    .from(clubPurchases)
    .where(and(eq(clubPurchases.profileId, profileId), eq(clubPurchases.product, "showcase"), eq(clubPurchases.status, "paid")))
    .limit(1);
  return Boolean(row);
}

/** A profile's purchases, newest first. */
export async function profilePurchases(profileId: string, limit = 20, executor: Executor = db) {
  return executor
    .select({
      id: clubPurchases.id,
      product: clubPurchases.product,
      provider: clubPurchases.provider,
      status: clubPurchases.status,
      amountCents: clubPurchases.amountCents,
      creditsPaid: clubPurchases.creditsPaid,
      createdAt: clubPurchases.createdAt,
    })
    .from(clubPurchases)
    .where(eq(clubPurchases.profileId, profileId))
    .orderBy(desc(clubPurchases.createdAt))
    .limit(limit);
}
