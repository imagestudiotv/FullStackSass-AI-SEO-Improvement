import "server-only";

import { and, eq, ne, notInArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubFollows, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { businessProfileSql } from "./pro";

/**
 * "Businesses you might like" (Daniel, 2026-12-08, after the 5th post of
 * the feed): a few Business profiles (lib/club/pro.ts businessProfileSql) that
 * are visible, not the one the viewer acts as and not already followed by
 * it (their other profiles are offered like any other, 19 Dec 2026). The order changes every UTC day (md5 of id + day),
 * so the same few do not always lead.
 */

export type BusinessCard = {
  id: string;
  handle: string;
  businessName: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  category: string | null;
  country: string | null;
};

export const BUSINESSES_SHOWN = 8;

export async function businessesYouMightLike(
  viewer: { actingId: string | null },
  options: { limit?: number; now?: Date } = {},
  executor: Executor = db,
): Promise<BusinessCard[]> {
  const day = (options.now ?? new Date()).toISOString().slice(0, 10);
  const conditions = [eq(clubProfiles.visibility, "visible"), businessProfileSql, listedProfileSql];
  if (viewer.actingId) {
    conditions.push(ne(clubProfiles.id, viewer.actingId));
    conditions.push(sql`not exists (select 1 from ${clubFollows} f where f.follower_profile_id = ${viewer.actingId} and f.followed_profile_id = "club_profiles"."id")`);
  }
  return executor
    .select({
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      description: clubProfiles.description,
      logoUrl: clubProfiles.logoUrl,
      coverUrl: clubProfiles.coverUrl,
      category: clubProfiles.category,
      country: clubProfiles.country,
    })
    .from(clubProfiles)
    .where(and(...conditions))
    .orderBy(sql`md5(${clubProfiles.id}::text || ${day})`)
    .limit(options.limit ?? BUSINESSES_SHOWN);
}

/**
 * The carousel shows at least this many cards (client, 22 Dec 2026: "2 cards
 * missing ... add the first website from the list until the new business
 * will join"). While the Network has few Business profiles, the empty places
 * go to other listed members.
 */
export const BUSINESSES_MIN_CARDS = 4;

/**
 * The feed carousel's cards: businessesYouMightLike first, then, only when
 * there are fewer than BUSINESSES_MIN_CARDS of them, other visible, listed
 * profiles (never the one the viewer acts as, never a card twice): first
 * ones the viewer does not follow yet, then the rest, in the same daily order.
 */
export async function carouselBusinesses(
  viewer: { actingId: string | null },
  options: { now?: Date; min?: number } = {},
  executor: Executor = db,
): Promise<BusinessCard[]> {
  const business = await businessesYouMightLike(viewer, { now: options.now }, executor);
  const min = options.min ?? BUSINESSES_MIN_CARDS;
  if (business.length >= min) return business;
  const day = (options.now ?? new Date()).toISOString().slice(0, 10);
  const conditions = [eq(clubProfiles.visibility, "visible"), listedProfileSql];
  if (viewer.actingId) conditions.push(ne(clubProfiles.id, viewer.actingId));
  if (business.length) conditions.push(notInArray(clubProfiles.id, business.map((card) => card.id)));
  const followed = viewer.actingId
    ? sql`exists (select 1 from ${clubFollows} f where f.follower_profile_id = ${viewer.actingId} and f.followed_profile_id = "club_profiles"."id")`
    : sql`false`;
  const fill = await executor
    .select({
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      description: clubProfiles.description,
      logoUrl: clubProfiles.logoUrl,
      coverUrl: clubProfiles.coverUrl,
      category: clubProfiles.category,
      country: clubProfiles.country,
    })
    .from(clubProfiles)
    .where(and(...conditions))
    .orderBy(sql`case when ${followed} then 1 else 0 end`, sql`md5(${clubProfiles.id}::text || ${day})`)
    .limit(min - business.length);
  return [...business, ...fill];
}
