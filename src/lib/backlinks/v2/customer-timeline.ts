import "server-only";

import { eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { placements } from "@/lib/db/schema";

import { linkTimeline, type LinkTimeline } from "./customer-status";
import { matchingV2Enabled } from "./settings";

/**
 * The v2 status and dates of the links on one page of a customer's report
 * (lib/reporting/backlinks.ts listLinks gives the ids, already scoped to the
 * customer's website). Null while the switch is off: the report is then
 * exactly as before.
 */
export async function linkTimelines(placementIds: string[]): Promise<Record<string, LinkTimeline> | null> {
  if (!(await matchingV2Enabled())) return null;
  const ids = placementIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (ids.length === 0) return {};
  const replacement = alias(placements, "replacement");
  const rows = await db
    .select({
      id: placements.id,
      status: placements.status,
      createdAt: placements.createdAt,
      publishedAt: placements.publishedAt,
      liveAt: placements.liveAt,
      removedAt: placements.removedAt,
      removedDetectedAt: placements.removedDetectedAt,
      lastVerifiedAt: placements.lastVerifiedAt,
      replacedByPlacementId: placements.replacedByPlacementId,
      replacementPlacedAt: replacement.createdAt,
    })
    .from(placements)
    .leftJoin(replacement, eq(replacement.id, placements.replacedByPlacementId))
    .where(inArray(placements.id, ids));
  const out: Record<string, LinkTimeline> = {};
  for (const row of rows) {
    const timeline = linkTimeline(row);
    if (timeline) out[row.id] = timeline;
  }
  return out;
}
