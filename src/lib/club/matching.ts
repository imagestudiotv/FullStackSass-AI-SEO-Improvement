import "server-only";

import { createHash } from "node:crypto";

import { and, desc, eq, notInArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubConnections, clubProfiles, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { matchReasons, matchScore, type MatchReason } from "./matching-rules";
import { utcDay } from "./upvotes";

/**
 * Business Match for one of the member's profiles: the visible, listed
 * businesses its facts fit best (matching-rules.ts), strongest first. Left
 * out: the member's own, those it is connected with, a request either side
 * declined or still has to answer, and one it asked before today - a request
 * sent today stays, so the suggestion does not change under the click.
 */

/** How many businesses are compared: the same country first, then the newest. */
export const MATCH_CANDIDATES = 600;
/** How many suggestions "Show another" goes through. */
export const MATCHES_MAX = 10;

export type BusinessMatch = { id: string; handle: string; businessName: string; logoUrl: string | null; category: string | null; description: string | null; reasons: MatchReason[] };

/** `facts` false: the profile says neither its category nor what it is open to, so nothing can be compared. */
export type MatchResult = { facts: boolean; matches: BusinessMatch[] };

const facts = { category: clubProfiles.category, country: clubProfiles.country, openTo: clubProfiles.openTo, language: websites.language };

export async function businessMatches(input: { profileId: string; ownIds: string[]; now?: Date }, executor: Executor = db): Promise<MatchResult> {
  const now = input.now ?? new Date();
  const [mine] = await executor.select(facts).from(clubProfiles).leftJoin(websites, eq(websites.id, clubProfiles.websiteId)).where(eq(clubProfiles.id, input.profileId)).limit(1);
  if (!mine) return { facts: false, matches: [] };
  if (!mine.category?.trim() && !(Array.isArray(mine.openTo) && mine.openTo.length)) return { facts: false, matches: [] };

  const pairs = await executor
    .select({ requester: clubConnections.requesterProfileId, addressee: clubConnections.addresseeProfileId, status: clubConnections.status, createdAt: clubConnections.createdAt })
    .from(clubConnections)
    .where(or(eq(clubConnections.requesterProfileId, input.profileId), eq(clubConnections.addresseeProfileId, input.profileId)));
  const today = new Date(`${utcDay(now)}T00:00:00Z`);
  const left = new Set([input.profileId, ...input.ownIds]);
  for (const pair of pairs) {
    const asked = pair.requester === input.profileId;
    if (asked && pair.status === "pending" && pair.createdAt >= today) continue;
    left.add(asked ? pair.addressee : pair.requester);
  }

  const country = mine.country?.trim().toLowerCase() ?? "";
  const rows = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, description: clubProfiles.description, ...facts })
    .from(clubProfiles)
    .leftJoin(websites, eq(websites.id, clubProfiles.websiteId))
    .where(and(eq(clubProfiles.visibility, "visible"), listedProfileSql, notInArray(clubProfiles.id, [...left])))
    .orderBy(desc(sql`(lower(btrim(coalesce(${clubProfiles.country}, ''))) = ${country}::text)`), desc(clubProfiles.createdAt))
    .limit(MATCH_CANDIDATES);

  // Equal scores keep one order for this business, not the alphabet's.
  const order = (id: string) => createHash("sha256").update(`${input.profileId}:${id}`).digest("hex");
  const matches = rows
    .map((row) => ({ row, reasons: matchReasons(mine, row) }))
    .filter(({ reasons }) => reasons.length > 0)
    .map(({ row, reasons }) => ({ row, reasons, score: matchScore(reasons), order: order(row.id) }))
    .sort((a, b) => b.score - a.score || (a.order < b.order ? -1 : 1))
    .slice(0, MATCHES_MAX)
    .map(({ row, reasons }) => ({ id: row.id, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl, category: row.category, description: row.description, reasons }));
  return { facts: true, matches };
}
