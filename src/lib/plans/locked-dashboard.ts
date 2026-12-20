import "server-only";

import { eq, sql } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/lib/db";
import { networkRegistrations, websites } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_JOIN_COPY } from "@/lib/i18n/network-join";
import { getOnboardingState } from "@/lib/onboarding/steps";
import { pointsEnabled } from "@/lib/points/switch";

import type { PlanLock } from "./locked-tools";

/**
 * Whether a website without a plan keeps the dashboard, with its tools
 * locked, instead of being sent to the plan step (19 December 2026 ticket):
 * it joined with the Network's own choice (Free or Business Pro), or it had a
 * plan or a free Grow period that ended.
 *
 * Not for a sign-up that never got to the end: someone who came for a plan
 * and has not chosen one yet still lands on the plan step, as before.
 *
 * Only decides what is SHOWN. Asked after the plan check said no
 * (lib/billing/require-plan.ts); it never makes anything work.
 */
export const keepsLockedDashboard = cache(async (websiteId: string): Promise<boolean> => {
  if (!(await pointsEnabled())) return false;
  const [row] = await db
    .select({
      keeps: sql<boolean>`(
        exists (select 1 from ${networkRegistrations} r where r.website_id = ${websiteId}::uuid)
        or exists (select 1 from plan_grants g where g.website_id = ${websiteId}::uuid)
        or exists (select 1 from subscriptions s where s.website_id = ${websiteId}::uuid and s.plan_id is not null and s.status in ('canceled', 'unpaid'))
      )`,
    })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  return row?.keeps === true;
});

/** The menu's lock for the caller's own website, or null when its tools are open (or it is sent to the plan step). Asks what requirePlan asks, so menu and page agree. */
export async function planLockFor(orgId: string, websiteId: string, locale: Locale): Promise<PlanLock | null> {
  if (!(await keepsLockedDashboard(websiteId))) return null;
  if ((await getOnboardingState(orgId)).hasPlan || (await getOnboardingState(orgId, websiteId)).hasPlan) return null;
  return { websiteId, label: NETWORK_JOIN_COPY[locale].locked.menuLabel };
}
