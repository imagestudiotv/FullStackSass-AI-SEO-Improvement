import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, platformControls, subscriptions } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { FORCE_NOFOLLOW_CONTROL_KEY, PAID_STATUSES } from "./config";
import { resolveDofollow, sameDofollow } from "./dofollow-rules";

/**
 * The stored link state of each profile (docs/network.md, "dofollow"): the
 * facts read here, the rule in dofollow-rules.ts. Called daily by the club
 * job, after a badge check, after a profile is created and by the
 * dofollow checkout (next wave) after it writes purchased_*.
 */

/** Whether the administrators' switch forces every Network link to nofollow. A missing row is OFF. */
export async function forceNofollowEnabled(executor: Executor = db): Promise<boolean> {
  try {
    const [row] = await executor
      .select({ enabled: platformControls.enabled })
      .from(platformControls)
      .where(eq(platformControls.key, FORCE_NOFOLLOW_CONTROL_KEY))
      .limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    // The safe answer when the switch cannot be read: nofollow.
    console.error("[club] the nofollow switch could not be read", error);
    return true;
  }
}

/**
 * SQL: the website has a paid plan live (Grow, Scale, Grow + Visibility, or
 * any paid row). `qualifiedWebsiteId` is the outer query's column, written
 * out ("websites"."id"): a column object would be rendered unqualified
 * and resolve to the subquery's own id.
 */
export function paidWebsiteSql(qualifiedWebsiteId: string) {
  return sql`exists (select 1 from ${subscriptions} s where s.website_id = ${sql.raw(qualifiedWebsiteId)} and s.status in (${sql.join(
    PAID_STATUSES.map((status) => sql`${status}`),
    sql`, `,
  )}) and s.plan_id is not null)`;
}

/** Which of these websites have a paid plan live. */
export async function paidWebsiteIds(websiteIds: string[], executor: Executor = db): Promise<Set<string>> {
  if (websiteIds.length === 0) return new Set();
  const rows = await executor
    .select({ websiteId: subscriptions.websiteId })
    .from(subscriptions)
    .where(and(inArray(subscriptions.websiteId, websiteIds), inArray(subscriptions.status, [...PAID_STATUSES]), sql`${subscriptions.planId} is not null`));
  return new Set(rows.map((row) => row.websiteId).filter((id): id is string => Boolean(id)));
}

/**
 * Recomputes dofollow_source/dofollow_until for the given profiles (all
 * when none are given) and writes the rows that changed. Returns how many
 * changed.
 */
export async function syncDofollow(profileIds?: string[], executor: Executor = db, now: Date = new Date()): Promise<number> {
  if (profileIds && profileIds.length === 0) return 0;
  const rows = await executor
    .select({
      id: clubProfiles.id,
      source: clubProfiles.dofollowSource,
      until: clubProfiles.dofollowUntil,
      purchasedForever: clubProfiles.purchasedDofollowForever,
      purchasedUntil: clubProfiles.purchasedDofollowUntil,
      badgeOk: clubProfiles.badgeOk,
      badgeCheckedAt: clubProfiles.badgeCheckedAt,
      subscriptionStatus: subscriptions.status,
      planId: subscriptions.planId,
      periodEnd: subscriptions.currentPeriodEnd,
    })
    .from(clubProfiles)
    .leftJoin(subscriptions, eq(subscriptions.websiteId, clubProfiles.websiteId))
    .where(profileIds ? inArray(clubProfiles.id, profileIds) : undefined);
  let changed = 0;
  for (const row of rows) {
    const paid = row.planId !== null && (PAID_STATUSES as readonly string[]).includes(row.subscriptionStatus ?? "");
    const next = resolveDofollow(
      {
        paid,
        periodEnd: row.periodEnd,
        purchasedForever: row.purchasedForever,
        purchasedUntil: row.purchasedUntil,
        badgeOk: row.badgeOk,
        badgeCheckedAt: row.badgeCheckedAt,
      },
      now,
    );
    if (sameDofollow(next, row)) continue;
    await executor
      .update(clubProfiles)
      .set({ dofollowSource: next.source, dofollowUntil: next.until, dofollowSyncedAt: now })
      .where(eq(clubProfiles.id, row.id));
    changed += 1;
  }
  return changed;
}
