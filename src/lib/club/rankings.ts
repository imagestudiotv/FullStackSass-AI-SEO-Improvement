import "server-only";

import { and, asc, desc, eq, notInArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, clubProfileUpvotes, clubRpEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { businessProfileSql } from "./pro";
import { isMissingClubSchema } from "./profiles";

/**
 * Business rankings from real reputation (club_rp_events, with dates): the
 * points a business earned this month (UTC, from the 1st), in the last 7 or 30
 * days ("Trending") or in all. Only Network businesses (pro.ts
 * businessProfileSql) that earned some have a position - no invented points.
 * The website listings always follow after them, without a position, also with
 * points (listingsAfterRanking; the design's rule, 16 Dec 2026). Both over visible,
 * listed profiles. Ties: profile upvotes, then name.
 */

export type RankingPeriod = "month" | "week" | "days30" | "all";

export type RankedBusiness = {
  id: string;
  handle: string;
  businessName: string;
  logoUrl: string | null;
  category: string | null;
  country: string | null;
  /** Reputation earned in the period. */
  points: number;
  upvotes: number;
  /** 1 for the first. */
  position: number;
};

/** The 1st of `now`'s month (UTC), as YYYY-MM-DD. */
export function monthStartDay(now: Date): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** The first of the last `days` UTC days, today included, as YYYY-MM-DD. */
export function rollingStartDay(now: Date, days: number): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1))).toISOString().slice(0, 10);
}

const upvotesOf = sql<number>`(select count(*)::int from ${clubProfileUpvotes} u where u.profile_id = "club_profiles"."id")`;
/** The upvotes that order: those from the business's own account are shown but have no weight. */
const upvoteWeight = sql<number>`(select count(*)::int from ${clubProfileUpvotes} u where u.profile_id = "club_profiles"."id" and not u.same_account)`;

/** The period's first day; null: from the beginning. */
function startDay(period: RankingPeriod, now: Date): string | null {
  if (period === "all") return null;
  return period === "month" ? monthStartDay(now) : rollingStartDay(now, period === "week" ? 7 : 30);
}

function pointsOf(period: RankingPeriod, now: Date) {
  const from = startDay(period, now);
  return from
    ? sql<number>`coalesce((select sum(e.amount) from ${clubRpEvents} e where e.profile_id = "club_profiles"."id" and e.day >= ${from}::date), 0)::int`
    : sql<number>`coalesce((select sum(e.amount) from ${clubRpEvents} e where e.profile_id = "club_profiles"."id"), 0)::int`;
}

export async function reputationRanking(
  options: { period: RankingPeriod; limit: number; offset?: number; now?: Date },
  executor: Executor = db,
): Promise<{ total: number; entries: RankedBusiness[] }> {
  const points = pointsOf(options.period, options.now ?? new Date());
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const where = and(eq(clubProfiles.visibility, "visible"), listedProfileSql, businessProfileSql, sql`${points} > 0`);
  const [count] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfiles).where(where);
  const rows = await executor
    .select({
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      category: clubProfiles.category,
      country: clubProfiles.country,
      points,
      upvotes: upvotesOf,
    })
    .from(clubProfiles)
    .where(where)
    .orderBy(desc(points), desc(upvoteWeight), asc(clubProfiles.businessName), asc(clubProfiles.id))
    .limit(options.limit)
    .offset(offset);
  return {
    total: Number(count?.n ?? 0),
    entries: rows.map((row, index) => ({ ...row, points: Number(row.points), upvotes: Number(row.upvotes), position: offset + index + 1 })),
  };
}

export type WebsiteListing = SideBusiness & { /** Reputation earned in the period; 0 without any. */ points: number };

/**
 * The website listings (profiles that are not a Network business): the
 * design's rows after the ranking, "—" instead of a position. By the points of
 * the period, then upvotes, then name. `limit` 0 only counts them.
 */
export async function listingsAfterRanking(options: { period: RankingPeriod; limit: number; now?: Date }, executor: Executor = db): Promise<{ total: number; entries: WebsiteListing[] }> {
  const points = pointsOf(options.period, options.now ?? new Date());
  const where = and(eq(clubProfiles.visibility, "visible"), listedProfileSql, sql`not ${businessProfileSql}`);
  const [count] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfiles).where(where);
  const total = Number(count?.n ?? 0);
  if (options.limit <= 0 || total === 0) return { total, entries: [] };
  const rows = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, category: clubProfiles.category, points })
    .from(clubProfiles)
    .where(where)
    .orderBy(desc(points), desc(upvoteWeight), sql`lower(${clubProfiles.businessName}) asc`, asc(clubProfiles.id))
    .limit(options.limit);
  return { total, entries: rows.map((row) => ({ ...row, points: Math.max(0, Number(row.points)) })) };
}

export type SideBusiness = { id: string; handle: string; businessName: string; logoUrl: string | null; category: string | null };

/**
 * "Discover businesses" (side box): `limit` visible, listed businesses, a
 * different choice every UTC day, the same for everyone that day; never the
 * one the viewer acts as. Those with a logo or a description come first.
 */
export async function discoverToday(limit: number, excludeIds: string[], now: Date, executor: Executor = db): Promise<SideBusiness[]> {
  const day = now.toISOString().slice(0, 10);
  return executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, category: clubProfiles.category })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.visibility, "visible"), listedProfileSql, excludeIds.length ? notInArray(clubProfiles.id, excludeIds) : undefined))
    .orderBy(sql`(${clubProfiles.logoUrl} is null and ${clubProfiles.description} is null)`, sql`md5(${clubProfiles.id}::text || ${day}::text)`)
    .limit(limit);
}

export type SideBoxes = { discover: SideBusiness[]; top: RankedBusiness[] };

export const NO_SIDE_BOXES: SideBoxes = { discover: [], top: [] };

/** The right column's "Discover businesses" and "Top businesses this month"; a box that cannot be read is empty, never an error page. */
export async function loadSideBoxes(ownProfileIds: string[], now: Date = new Date()): Promise<SideBoxes> {
  const safe = async <T>(work: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      if (!isMissingClubSchema(error)) console.error("[club] a side box could not be read", error);
      return fallback;
    }
  };
  const [discover, top] = await Promise.all([
    safe<SideBusiness[]>(() => discoverToday(3, ownProfileIds, now), []),
    safe<RankedBusiness[]>(async () => (await reputationRanking({ period: "month", limit: 3, now })).entries, []),
  ]);
  return { discover, top };
}
