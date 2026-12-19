import "server-only";

import { and, eq, ne, sql } from "drizzle-orm";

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
