import "server-only";

import { calendarMonth } from "@/lib/billing/entitlement-period";
import { nextFreeSlotAt, usedInWindow } from "@/lib/billing/spend-quota";
import { freeSnapshotRule, starterCheckRule, weeklyCheckRule } from "@/lib/geo/check-limits";
import { FREE_PLAN } from "@/lib/plans/free-plan";
import { freePlanSnapshotsThisMonth, isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { STARTER_PLAN } from "@/lib/plans/starter";
import { isStarterWebsite } from "@/lib/usage";

/**
 * When this website's next "Check now" is available, or null when one is
 * available now - so the page can disable the button and say "Next check on
 * ..." instead of letting the customer press and be refused.
 *
 * Counted exactly as runGeoCheck (lib/geo/actions.ts) refuses, and only
 * reads:
 *  - Free: the month's snapshot is used when either the reservations under
 *    freeSnapshotRule or the days with results this UTC month reach
 *    FREE_PLAN.visibilitySnapshotsPerMonth; the next is at the start of next
 *    month.
 *  - Starter: the month's check is used under starterCheckRule, by the Monday
 *    run or a press; the next is at the start of next month.
 *  - Every plan: the rolling seven-day cap (weeklyCheckRule), free again when
 *    its oldest live slot ages out (nextFreeSlotAt).
 * The later of the two wins. The hourly limits are not counted: they clear
 * within the hour and the server still refuses with its own message.
 */
export async function nextCheckAt(websiteId: string, now: Date = new Date()): Promise<Date | null> {
  const free = await isFreePlanWebsite(websiteId);
  const starter = !free && (await isStarterWebsite(websiteId));
  const [reserved, snapshots, starterUsed, weekly] = await Promise.all([
    free ? usedInWindow(freeSnapshotRule(websiteId, now), now) : Promise.resolve(0),
    free ? freePlanSnapshotsThisMonth(websiteId, now) : Promise.resolve(0),
    starter ? usedInWindow(starterCheckRule(websiteId, now), now) : Promise.resolve(0),
    nextFreeSlotAt(weeklyCheckRule(websiteId), now),
  ]);
  let next: Date | null = null;
  if (free && Math.max(reserved, snapshots) >= FREE_PLAN.visibilitySnapshotsPerMonth) next = calendarMonth(now).end;
  if (starterUsed >= STARTER_PLAN.visibilityChecksPerMonth) next = calendarMonth(now).end;
  if (weekly && weekly.getTime() > now.getTime() && (!next || weekly > next)) next = weekly;
  return next;
}
