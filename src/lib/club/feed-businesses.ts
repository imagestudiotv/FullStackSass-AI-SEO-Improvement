import "server-only";

import { and, asc, eq, ilike, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { PINNED_HANDLES } from "./config";
import { listedProfileSql } from "./listing";
import { businessProfileSql } from "./pro";
import { card, cardColumns, type ClubCard } from "./profiles";

/**
 * The businesses behind the feed's "Explore businesses" button (16 Dec 2026
 * design): the directory's order and search words (profiles.ts
 * listDirectory), with its three lists - every profile, the Network's
 * businesses, the website listings.
 */
export const FEED_BUSINESS_TYPES = ["all", "business", "web"] as const;
export type FeedBusinessType = (typeof FEED_BUSINESS_TYPES)[number];

export function readFeedBusinessType(value: unknown): FeedBusinessType {
  return (FEED_BUSINESS_TYPES as readonly unknown[]).includes(value) ? (value as FeedBusinessType) : "all";
}

export async function feedBusinesses(query: { q?: string; type: FeedBusinessType; limit: number }, executor: Executor = db): Promise<ClubCard[]> {
  const words = String(query.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const conditions: (SQL | undefined)[] = [eq(clubProfiles.visibility, "visible"), listedProfileSql];
  for (const word of words) {
    const pattern = `%${word.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`;
    conditions.push(
      or(
        ilike(clubProfiles.businessName, pattern),
        ilike(clubProfiles.handle, pattern),
        ilike(clubProfiles.description, pattern),
        ilike(clubProfiles.category, pattern),
        ilike(clubProfiles.country, pattern),
        ilike(clubProfiles.websiteUrl, pattern),
      ),
    );
  }
  if (query.type === "business") conditions.push(businessProfileSql);
  if (query.type === "web") conditions.push(sql`not ${businessProfileSql}`);
  const pinned = PINNED_HANDLES.length
    ? sql`case when ${clubProfiles.handle} in (${sql.join(
        PINNED_HANDLES.map((handle) => sql`${handle}`),
        sql`, `,
      )}) then 0 else 1 end`
    : sql`1`;
  const rows = await executor
    .select(cardColumns)
    .from(clubProfiles)
    .where(and(...conditions))
    .orderBy(pinned, sql`case when ${businessProfileSql} then 0 else 1 end`, sql`${cardColumns.rp} desc`, sql`${cardColumns.upvotes} desc`, sql`lower(${clubProfiles.businessName}) asc`, asc(clubProfiles.id))
    .limit(query.limit);
  return rows.map(card);
}
