import "server-only";

import { sql } from "drizzle-orm";

import type { Executor } from "@/lib/db/types";

import { hostedThisMonth, linkEdges } from "./data";
import { graphBlocks, type BlockReason } from "./rules";
import { hostMonthlyCap, matchingV2Enabled } from "./settings";

/**
 * Backlink matching v2's graph rules at the moment a link is placed, INSIDE
 * the placement's transaction (lib/backlinks/managed.ts placeManagedLink) -
 * so every Place link obeys them while the switch is on, the review page's
 * manual form as much as the ranked one-click, and two administrators
 * placing on the same host at once cannot both slip under its monthly cap:
 * the host's advisory lock (held until the transaction ends) makes the
 * second wait for the first and count its link.
 *
 * Returns the rules a link host -> beneficiary breaks (swap, loop, cap,
 * repeat_host), [] when it may go ahead or while the switch is off. The
 * per-article maximum stays each path's own: the manual form keeps
 * MAX_PER_ARTICLE, the one-click MAX_PARTNER_LINKS_PER_ARTICLE (checked in
 * the ranking it places from).
 */
export async function v2PlacementBlocks(
  tx: Executor,
  input: { hostWebsiteId: string; beneficiaryWebsiteId: string },
  now: Date = new Date(),
): Promise<BlockReason[]> {
  if (!(await matchingV2Enabled(tx))) return [];
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`backlink-v2-host:${input.hostWebsiteId}`}, 0))`);
  const edges = await linkEdges(tx);
  const hosted = await hostedThisMonth([input.hostWebsiteId], tx);
  const cap = await hostMonthlyCap(tx);
  return graphBlocks(
    { edges, host: input.hostWebsiteId, target: input.beneficiaryWebsiteId, hostedThisMonth: hosted.get(input.hostWebsiteId) ?? 0, cap },
    now,
  );
}
