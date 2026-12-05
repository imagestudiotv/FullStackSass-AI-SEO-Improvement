"use server";

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { listMembershipsAdmin } from "@/lib/club/memberships";
import { PROMO_GRANT_MAX, REQUEST_STATUSES, type RequestStatus } from "@/lib/club/pay-config";
import { activePromotionsAdmin, cancelPromotion } from "@/lib/club/promotions";
import { grantPromoCredits, recentPromoGrants } from "@/lib/club/promo-credits";
import { db } from "@/lib/db";
import { clubProfiles, clubPurchases } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club, the paid side (docs/network.md "Monetisation"):
 * Pro and dofollow memberships, purchases, running promotions, promo-credit
 * grants and the paid sponsored-article / newsletter requests (handled by
 * hand). The force-nofollow switch (growth-club.ts) already overrides
 * purchased dofollow: lib/club/links.ts isDofollow reads it first. Every
 * change is audited.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REQUEST_PRODUCTS = ["sponsored_article", "newsletter_spotlight"];

export async function getGrowthClubPayAdmin() {
  await requireAdmin();
  const purchaseColumns = {
    id: clubPurchases.id,
    product: clubPurchases.product,
    provider: clubPurchases.provider,
    status: clubPurchases.status,
    amountCents: clubPurchases.amountCents,
    creditsPaid: clubPurchases.creditsPaid,
    createdAt: clubPurchases.createdAt,
    paidAt: clubPurchases.paidAt,
    details: clubPurchases.details,
    requestStatus: clubPurchases.requestStatus,
    handledBy: clubPurchases.handledBy,
    handledAt: clubPurchases.handledAt,
    adminNote: clubPurchases.adminNote,
    handle: clubProfiles.handle,
    businessName: clubProfiles.businessName,
  };
  const [memberships, purchases, requests, promotions, grants, [totals]] = await Promise.all([
    listMembershipsAdmin(),
    db.select(purchaseColumns).from(clubPurchases).leftJoin(clubProfiles, eq(clubProfiles.id, clubPurchases.profileId)).orderBy(desc(clubPurchases.createdAt)).limit(100),
    db
      .select(purchaseColumns)
      .from(clubPurchases)
      .leftJoin(clubProfiles, eq(clubProfiles.id, clubPurchases.profileId))
      .where(and(inArray(clubPurchases.product, REQUEST_PRODUCTS), eq(clubPurchases.status, "paid")))
      .orderBy(sql`case when ${clubPurchases.requestStatus} in ('new', 'in_progress') then 0 else 1 end`, desc(clubPurchases.paidAt))
      .limit(100),
    activePromotionsAdmin(),
    recentPromoGrants(),
    db
      .select({
        // Free engagement rewards (provider "reward") are listed but are not sales.
        paid: sql<number>`count(*) filter (where ${clubPurchases.status} = 'paid' and ${clubPurchases.provider} <> 'reward')::int`,
        revenue: sql<number>`coalesce(sum(${clubPurchases.amountCents}) filter (where ${clubPurchases.status} = 'paid'), 0)::int`,
        pending: sql<number>`count(*) filter (where ${clubPurchases.status} = 'pending')::int`,
      })
      .from(clubPurchases),
  ]);
  return {
    memberships,
    purchases,
    requests,
    promotions,
    grants,
    totals: { paid: Number(totals?.paid ?? 0), revenueCents: Number(totals?.revenue ?? 0), pending: Number(totals?.pending ?? 0) },
  };
}

/** A paid sponsored-article / newsletter request moves along (new -> in progress -> done, or declined). */
export async function setClubRequestStatus(purchaseId: string, status: RequestStatus, note: string): Promise<ActionResult<{ status: RequestStatus }>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(purchaseId)) || !REQUEST_STATUSES.includes(status)) return { ok: false, error: "Unknown request" };
  const done = await db.transaction(async (tx) => {
    const rows = await tx
      .update(clubPurchases)
      .set({ requestStatus: status, handledBy: admin.email, handledAt: new Date(), adminNote: String(note ?? "").slice(0, 1000) || null, updatedAt: new Date() })
      .where(and(eq(clubPurchases.id, purchaseId), inArray(clubPurchases.product, REQUEST_PRODUCTS), eq(clubPurchases.status, "paid")))
      .returning({ id: clubPurchases.id });
    if (rows.length === 0) return false;
    await recordAdminAction(
      { actorEmail: admin.email, action: "club.request_updated", targetType: "club_purchase", targetId: purchaseId, summary: `Network request marked ${status.replace("_", " ")}`, detail: { status } },
      tx,
    );
    return true;
  });
  if (!done) return { ok: false, error: "Unknown request" };
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { status } };
}

/** Stops a running promotion now. Nothing is refunded automatically: settle it in Stripe/PayPal, or grant credits back. */
export async function cancelClubPromotion(promotionId: string): Promise<ActionResult<{ cancelled: boolean }>> {
  const admin = await requireAdmin();
  if (!UUID.test(String(promotionId))) return { ok: false, error: "Unknown promotion" };
  const done = await db.transaction(async (tx) => {
    if (!(await cancelPromotion(promotionId, admin.email, tx))) return false;
    await recordAdminAction({ actorEmail: admin.email, action: "club.promotion_cancelled", targetType: "club_promotion", targetId: promotionId, summary: "Stopped a Network promotion" }, tx);
    return true;
  });
  if (!done) return { ok: false, error: "Unknown or already stopped promotion" };
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { cancelled: true } };
}

/** Adds promo credits to a profile's wallet by hand (a goodwill credit, a refund in credits). */
export async function grantClubPromoCredits(handle: string, amount: number, reason: string): Promise<ActionResult<{ balance: number }>> {
  const admin = await requireAdmin();
  const value = Number(amount);
  if (!Number.isInteger(value) || value <= 0 || value > PROMO_GRANT_MAX) return { ok: false, error: `Enter a whole number from 1 to ${PROMO_GRANT_MAX}` };
  const [profile] = await db
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(eq(clubProfiles.handle, String(handle ?? "").trim().replace(/^@/, "").toLowerCase()))
    .limit(1);
  if (!profile) return { ok: false, error: "No profile has that handle" };
  const text = String(reason ?? "").trim().slice(0, 200) || "Adjustment by RepGet";
  const result = await db.transaction(async (tx) => {
    const granted = await grantPromoCredits(
      { profileId: profile.id, amount: value, kind: "adjustment", reason: text, idempotencyKey: `admin:${crypto.randomUUID()}`, createdBy: admin.email },
      tx,
    );
    if (granted.ok) {
      await recordAdminAction(
        { actorEmail: admin.email, action: "club.promo_credits_granted", targetType: "club_profile", targetId: profile.id, summary: `Granted ${value} promo credits`, detail: { amount: value, reason: text } },
        tx,
      );
    }
    return granted;
  });
  if (!result.ok) return { ok: false, error: "The credits could not be granted" };
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { balance: result.balance } };
}
