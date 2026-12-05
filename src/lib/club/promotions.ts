import "server-only";

import { and, desc, eq, gt, inArray, isNull, lte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPostUpvotes, clubPosts, clubProfiles, clubPromotions } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import type { FeedPost } from "./feed";
import { CLUB_PRODUCTS, type ClubProductId, type PromotionLabel } from "./pay-config";
import { card, cardColumns, type ClubCard } from "./profiles";
import { promotionWindow } from "./promotion-rules";

/**
 * Paid placements (docs/network.md, "Promotions"): Quick Boost (24 h),
 * Featured Profile (7 days), Visibility Plus (30 days) put a profile in the
 * directory's sponsored slots; Promote a Post puts a post in the feed's.
 * They are read here apart from the organic order and placed by
 * promotion-rules.ts placeSponsored (fixed slots, labelled), and they end by
 * themselves: every read asks for starts_at <= now < ends_at.
 *
 * Which of several running promotions fill the slots rotates every hour
 * (md5 of the promotion id and the hour), so each gets its turn.
 */

const PROFILE_KINDS = ["quick_boost", "featured_profile", "visibility_plus"] as const;

function liveAt(now: Date) {
  return and(isNull(clubPromotions.cancelledAt), lte(clubPromotions.startsAt, now), gt(clubPromotions.endsAt, now));
}

function hourOf(now: Date): string {
  return now.toISOString().slice(0, 13);
}

/** Profiles with a running profile promotion, rotated, one entry per profile, at most `limit`. */
export async function sponsoredProfiles(limit: number, executor: Executor = db, now: Date = new Date()): Promise<{ item: ClubCard; label: PromotionLabel }[]> {
  if (limit <= 0) return [];
  const rows = await executor
    .select({ ...cardColumns, label: clubPromotions.label })
    .from(clubPromotions)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPromotions.profileId))
    .where(and(liveAt(now), inArray(clubPromotions.kind, [...PROFILE_KINDS]), eq(clubProfiles.visibility, "visible")))
    .orderBy(sql`md5(${clubPromotions.id}::text || ${hourOf(now)})`)
    .limit(limit * 4);
  const seen = new Set<string>();
  const out: { item: ClubCard; label: PromotionLabel }[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    const { label, ...rest } = row;
    out.push({ item: card(rest), label: label === "featured" ? "featured" : "sponsored" });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Visibility Plus ("A 30-day sponsored profile campaign across eligible
 * Network placements"): besides Explore's sponsored slots (sponsoredProfiles
 * above), its profiles also fill the sponsored profile places of the feed
 * and the right rail (components/network/pay/sponsored.tsx
 * sponsoredProfilesFor). Rotated hourly, one entry per profile, at most
 * `limit`, never one of `exclude` (e.g. the viewer's own profiles).
 */
export async function visibilityPlusProfiles(limit: number, exclude: string[] = [], executor: Executor = db, now: Date = new Date()): Promise<{ item: ClubCard; label: PromotionLabel }[]> {
  if (limit <= 0) return [];
  const rows = await executor
    .select(cardColumns)
    .from(clubPromotions)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPromotions.profileId))
    .where(and(liveAt(now), eq(clubPromotions.kind, "visibility_plus"), eq(clubProfiles.visibility, "visible")))
    .orderBy(sql`md5(${clubPromotions.id}::text || ${hourOf(now)})`)
    .limit((limit + exclude.length) * 4);
  const skip = new Set(exclude);
  const out: { item: ClubCard; label: PromotionLabel }[] = [];
  for (const row of rows) {
    if (skip.has(row.id)) continue;
    skip.add(row.id);
    out.push({ item: card(row), label: "sponsored" });
    if (out.length >= limit) break;
  }
  return out;
}

const postUpvotes = sql<number>`(select count(*)::int from ${clubPostUpvotes} u where u.post_id = "club_posts"."id")`;

/** Live posts with a running Promote a Post, rotated, at most `limit`. */
export async function sponsoredPosts(limit: number, executor: Executor = db, now: Date = new Date()): Promise<{ item: FeedPost; label: PromotionLabel }[]> {
  if (limit <= 0) return [];
  const rows = await executor
    .select({
      id: clubPosts.id,
      body: clubPosts.body,
      linkUrl: clubPosts.linkUrl,
      createdAt: clubPosts.createdAt,
      upvotes: postUpvotes,
      authorId: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      blogProfileId: clubProfiles.blogProfileId,
    })
    .from(clubPromotions)
    .innerJoin(clubPosts, eq(clubPosts.id, clubPromotions.postId))
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(
      and(
        liveAt(now),
        eq(clubPromotions.kind, "promote_post"),
        isNull(clubPosts.removedAt),
        isNull(clubPosts.deletedAt),
        eq(clubProfiles.visibility, "visible"),
      ),
    )
    .orderBy(sql`md5(${clubPromotions.id}::text || ${hourOf(now)})`)
    .limit(limit * 4);
  const seen = new Set<string>();
  const out: { item: FeedPost; label: PromotionLabel }[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push({
      label: "sponsored",
      item: {
        id: row.id,
        body: row.body,
        linkUrl: row.linkUrl,
        createdAt: row.createdAt,
        upvotes: Number(row.upvotes),
        author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl, team: row.blogProfileId !== null },
      },
    });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Starts the promotion a purchase paid for, inside the fulfilment's
 * transaction. One per purchase (unique purchase_id): a replay finds it and
 * adds nothing. Bought again while one runs, it starts when that one ends.
 * `days` overrides the product's length, for an engagement reward's boost
 * (lib/club/reward-grants.ts); a purchase always runs the product's own.
 */
export async function startPromotion(
  tx: Executor,
  input: { purchaseId: string; profileId: string; product: ClubProductId; postId?: string | null; days?: number },
  now: Date = new Date(),
): Promise<boolean> {
  const product = CLUB_PRODUCTS[input.product];
  if (product.kind !== "promotion" || !product.days || !product.label) throw new Error(`${input.product} is not a promotion`);
  const postId = product.target === "post" ? (input.postId ?? null) : null;
  if (product.target === "post" && !postId) throw new Error(`${input.product} needs a post`);
  const [latest] = await tx
    .select({ endsAt: sql<Date | null>`max(${clubPromotions.endsAt})` })
    .from(clubPromotions)
    .where(
      and(
        eq(clubPromotions.profileId, input.profileId),
        eq(clubPromotions.kind, input.product),
        isNull(clubPromotions.cancelledAt),
        postId ? eq(clubPromotions.postId, postId) : sql`true`,
      ),
    );
  const latestEnd = latest?.endsAt ? new Date(latest.endsAt) : null;
  const window = promotionWindow(input.days && input.days > 0 ? input.days : product.days, latestEnd, now);
  const rows = await tx
    .insert(clubPromotions)
    .values({ profileId: input.profileId, postId, kind: input.product, label: product.label, purchaseId: input.purchaseId, ...window, createdAt: now })
    .onConflictDoNothing({ target: clubPromotions.purchaseId })
    .returning({ id: clubPromotions.id });
  return rows.length > 0;
}

/** A profile's promotions, newest first (the promote page's "your campaigns"). */
export async function profilePromotions(profileId: string, limit = 20, executor: Executor = db) {
  return executor
    .select({
      id: clubPromotions.id,
      kind: clubPromotions.kind,
      label: clubPromotions.label,
      postId: clubPromotions.postId,
      startsAt: clubPromotions.startsAt,
      endsAt: clubPromotions.endsAt,
      cancelledAt: clubPromotions.cancelledAt,
    })
    .from(clubPromotions)
    .where(eq(clubPromotions.profileId, profileId))
    .orderBy(desc(clubPromotions.endsAt))
    .limit(limit);
}

/** Admin: running and upcoming promotions. */
export async function activePromotionsAdmin(executor: Executor = db, now: Date = new Date()) {
  return executor
    .select({
      id: clubPromotions.id,
      kind: clubPromotions.kind,
      label: clubPromotions.label,
      postId: clubPromotions.postId,
      startsAt: clubPromotions.startsAt,
      endsAt: clubPromotions.endsAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubPromotions)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPromotions.profileId))
    .where(and(isNull(clubPromotions.cancelledAt), gt(clubPromotions.endsAt, now)))
    .orderBy(clubPromotions.endsAt)
    .limit(200);
}

/** Admin: stops a promotion now (no automatic refund: the administrator settles it by hand). */
export async function cancelPromotion(promotionId: string, adminEmail: string, executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  const rows = await executor
    .update(clubPromotions)
    .set({ cancelledAt: now, cancelledBy: adminEmail })
    .where(and(eq(clubPromotions.id, promotionId), isNull(clubPromotions.cancelledAt)))
    .returning({ id: clubPromotions.id });
  return rows.length > 0;
}
