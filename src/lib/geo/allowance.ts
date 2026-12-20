import { eq } from "drizzle-orm";

import { isEntitled } from "@/lib/billing-shared";
import { db } from "@/lib/db";
import { plans, subscriptions } from "@/lib/db/schema";
import { maxPromptsForTier } from "@/lib/geo/shared";
import { FREE_PLAN } from "@/lib/plans/free-plan";
import { isFreePlanWebsite } from "@/lib/plans/free-plan-server";
import { GRANT_TIER } from "@/lib/plans/grant-rules";
import { activeGrant } from "@/lib/plans/grants";
import { STARTER_PLAN } from "@/lib/plans/starter";
import { isStarterWebsite } from "@/lib/usage";

/**
 * How many AI-visibility questions a website may track.
 *
 * Driven by the plan paying for THAT website, not the workspace: billing is
 * per site, so a customer on Scale for one domain and Grow for another gets
 * 50 on the first and 20 on the second.
 *
 * Deliberately forgiving about entitlement. Unlike article generation — which
 * spends money per run and so refuses outright without a live subscription —
 * this only decides how long a list may get. Someone whose webhook has not
 * landed yet, or whose card failed this morning, sees a working screen with
 * the default allowance rather than a page telling them they may track
 * nothing. The real spend gate is on the check itself, not on the list.
 */
export async function maxPromptsFor(websiteId: string): Promise<number> {
  // The Free plan's snapshot asks a few questions (lib/plans/free-plan.ts).
  if (await isFreePlanWebsite(websiteId)) return FREE_PLAN.visibilityQuestions;
  if (await isStarterWebsite(websiteId)) return STARTER_PLAN.visibilityQuestions;
  const [row] = await db
    .select({ tier: plans.tier, status: subscriptions.status })
    .from(subscriptions)
    .leftJoin(plans, eq(subscriptions.planId, plans.id))
    .where(eq(subscriptions.websiteId, websiteId))
    .limit(1);

  // A free Grow period (lib/plans/grants.ts) on a website whose own plan is not running.
  if (!isEntitled(row?.status) && (await activeGrant(websiteId))) return maxPromptsForTier(GRANT_TIER);

  return maxPromptsForTier(row?.tier);
}
