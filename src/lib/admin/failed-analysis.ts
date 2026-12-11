import { and, eq, inArray, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings, websites } from "@/lib/db/schema";

/**
 * Failed site analyses the administrators still have to look at (client,
 * 2026-12-04: "1 website with a failed analysis" stayed in the admin menu
 * and on the overview with no way to clear it but deleting the website).
 *
 * A failure counts until it is fixed (analysed again), the website is
 * deleted, or an administrator DISMISSES it. A dismissal is kept without a
 * migration, as the per-website admin settings are ("articles_per_day:<id>",
 * "backlink_exchange:<id>"): one credit_settings row
 * `failed_analysis_dismissed:<websiteId>`, value 1, its updated_at the moment
 * of the dismissal. It covers the failure it was given for only: a website
 * that fails again later (websites.updated_at moves past the dismissal)
 * counts again.
 */
export const DISMISSED_PREFIX = "failed_analysis_dismissed:";

export const dismissedKey = (websiteId: string) => `${DISMISSED_PREFIX}${websiteId}`;

/** The badge notice line these are counted in (lib/admin/badges.ts), where its Dismiss button sits. */
export const FAILED_ANALYSIS_WHAT = "websites with a failed analysis";

/** True for a website whose current failure an administrator dismissed. */
function dismissedSql(): SQL<boolean> {
  return sql<boolean>`exists (
    select 1 from ${creditSettings} cs
    where cs.key = ${DISMISSED_PREFIX} || ${websites.id}::text
      and cs.value > 0
      and cs.updated_at >= ${websites.updatedAt}
  )`;
}

/** Websites whose analysis failed and that nobody dismissed: what the admin badge and the overview count. */
export function openFailedAnalysisSql(): SQL | undefined {
  return and(eq(websites.status, "failed"), sql`not ${dismissedSql()}`);
}

/** Of these websites, the failed ones whose failure was dismissed (the Websites list marks them). */
export async function dismissedFailures(websiteIds: string[]): Promise<Set<string>> {
  if (websiteIds.length === 0) return new Set();
  const rows = await db
    .select({ id: websites.id })
    .from(websites)
    .where(and(inArray(websites.id, websiteIds), eq(websites.status, "failed"), dismissedSql()));
  return new Set(rows.map((row) => row.id));
}

/** The open failed analyses, newest failure first, for the Websites page's list with Retry and Dismiss. */
export async function openFailedAnalyses(limit = 20): Promise<{ id: string; domain: string; failedAt: Date }[]> {
  const rows = await db
    .select({ id: websites.id, domain: websites.domain, failedAt: websites.updatedAt })
    .from(websites)
    .where(openFailedAnalysisSql())
    .orderBy(sql`${websites.updatedAt} desc`)
    .limit(limit);
  return rows;
}
