import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import { isUnfollowed } from "@/lib/backlinks/follow";
import { applyCheck, classifyCheck } from "@/lib/backlinks/placements";
import type { LinkCheckResult } from "@/lib/backlinks/verify";
import { db } from "@/lib/db";
import { backlinkRequests, linkChecks, placements } from "@/lib/db/schema";

/**
 * Backlink matching v2: the MONTHLY re-check of every verified partner link
 * (inngest/functions/backlink-matching-v2.ts), on top of the existing
 * verifier (inngest/functions/verify-backlinks.ts), which moves credits.
 *
 * Each link's host page is fetched once (one fetch per page, as the verifier
 * does) and the link looked for, with its rel. The check is recorded through
 * the verifier's own applyCheck, so the link's history stays in one place.
 *
 * REMOVED: a link missing from a page that ANSWERED, on this check and on
 * the check before it (two in a row - a site in maintenance for an hour is
 * not a removal), is marked removed_detected_at and a replacement is queued
 * for the team (replacement_queued_at), who see it on the review queue page.
 * NOTHING IS REFUNDED here: the client's rule (2026-10-01, see
 * lib/backlinks/placements.ts "MISSING LINKS") is that an administrator
 * removes and refunds a missing link by hand. A page that could not be
 * reached is no verdict at all. A link found again later is un-marked, and
 * its queued replacement dropped unless one was already placed.
 */

export type RecheckVerdict = "present" | "present_nofollow" | "missing" | "unreachable";

/** What one fetch says about one link. */
export function parseRecheck(result: LinkCheckResult): RecheckVerdict {
  const outcome = classifyCheck(result);
  if (outcome === "alive") return isUnfollowed(result.rel) ? "present_nofollow" : "present";
  return outcome === "missing" ? "missing" : "unreachable";
}

/** Marked removed: this verdict and the previous recorded verdict are both "missing". */
export function shouldMarkRemoved(verdict: RecheckVerdict, previousVerdict: "alive" | "missing" | null): boolean {
  return verdict === "missing" && previousVerdict === "missing";
}

export type RecheckPlacement = { id: string; liveUrl: string; targetUrl: string; removedDetectedAt: Date | null };

/** Verified links to re-check (and those marked removed but not replaced, which may have come back). */
export async function placementsForRecheck(limit: number): Promise<RecheckPlacement[]> {
  const rows = await db
    .select({
      id: placements.id,
      liveUrl: placements.liveUrl,
      targetUrl: backlinkRequests.targetUrl,
      removedDetectedAt: placements.removedDetectedAt,
    })
    .from(placements)
    .innerJoin(backlinkRequests, eq(backlinkRequests.id, placements.requestId))
    .where(and(eq(placements.status, "live"), isNotNull(placements.liveUrl), isNull(placements.replacedByPlacementId)))
    .orderBy(sql`${placements.lastVerifiedAt} asc nulls first`, placements.id)
    .limit(limit);
  return rows.map((row) => ({ ...row, liveUrl: row.liveUrl! }));
}

/** The verdict recorded before the latest one ("alive" | "missing"; errors are not verdicts), or null. */
async function previousVerdict(placementId: string): Promise<"alive" | "missing" | null> {
  const rows = await db
    .select({ outcome: linkChecks.outcome, alive: linkChecks.alive })
    .from(linkChecks)
    .where(and(eq(linkChecks.placementId, placementId), or(isNull(linkChecks.outcome), inArray(linkChecks.outcome, ["alive", "missing"]))))
    .orderBy(desc(linkChecks.checkedAt))
    .limit(2);
  const row = rows[1];
  if (!row) return null;
  return (row.outcome ?? (row.alive ? "alive" : "missing")) as "alive" | "missing";
}

export type RecheckOutcome = "kept" | "nofollow" | "marked_removed" | "missing_once" | "came_back" | "unreachable";

/** Records one re-check of one placement and applies what it means. */
export async function recordRecheck(placement: RecheckPlacement, result: LinkCheckResult, now: Date = new Date()): Promise<RecheckOutcome> {
  const verdict = parseRecheck(result);
  await applyCheck(placement.id, classifyCheck(result), result.httpStatus, now, { rel: result.rel ?? null, error: result.error });
  if (verdict === "unreachable") return "unreachable";

  if (verdict === "present" || verdict === "present_nofollow") {
    if (placement.removedDetectedAt) {
      await db
        .update(placements)
        .set({ removedDetectedAt: null, replacementQueuedAt: null, updatedAt: now })
        .where(and(eq(placements.id, placement.id), isNull(placements.replacedByPlacementId)));
      return "came_back";
    }
    return verdict === "present" ? "kept" : "nofollow";
  }

  if (placement.removedDetectedAt) return "marked_removed";
  if (!shouldMarkRemoved(verdict, await previousVerdict(placement.id))) return "missing_once";
  await db
    .update(placements)
    .set({ removedDetectedAt: now, replacementQueuedAt: now, updatedAt: now })
    .where(and(eq(placements.id, placement.id), isNull(placements.removedDetectedAt)));
  return "marked_removed";
}
