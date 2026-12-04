import { and, eq, lt, notInArray, or } from "drizzle-orm";

import { isEntitledToSpend } from "@/lib/billing/entitled";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { queueAnalysis } from "@/lib/websites/analysis-quota";

/** An analysis takes well under a minute; one this old is not coming back. */
export const STALE_ANALYSIS_MS = 15 * 60 * 1000;

/**
 * Queues the site analysis again for a website whose last attempt failed or
 * stalled - the work behind the customer's "Try again"
 * (lib/websites/actions.ts reanalyzeWebsite) and the administrators' "Retry
 * analysis" (lib/admin/failed-analysis-actions.ts). NOT A SERVER ACTION and
 * no access check of its own: each caller checks who may do this first.
 *
 * A paid site draws on its workspace's hourly ceiling; an unpaid one (still
 * in onboarding) on the bounded free allowance (analysis-quota.ts). Billed to
 * the website's owner, whoever pressed the button.
 *
 * Claimed atomically: only a site that is not already being analysed moves to
 * "pending", so simultaneous presses queue one crawl, not several. A run that
 * died without reaching onFailure stops blocking after STALE_ANALYSIS_MS. The
 * claim, the reservation and the job commit together; a press that finds it
 * already running backs out of all three.
 */
export async function requeueWebsiteAnalysis(site: { id: string; organizationId: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const entitled = await isEntitledToSpend(site.id, { freeArticles: true });
  const queued = await queueAnalysis(site.organizationId, { entitled: entitled.ok, websiteId: site.id }, async (tx) => {
    const claimed = await tx
      .update(websites)
      .set({ status: "pending", updatedAt: new Date() })
      .where(
        and(
          eq(websites.id, site.id),
          or(notInArray(websites.status, ["pending", "crawling"]), lt(websites.updatedAt, new Date(Date.now() - STALE_ANALYSIS_MS))),
        ),
      )
      .returning({ id: websites.id });
    return claimed.length > 0 ? site.id : false;
  });
  if (!queued.ok) return { ok: false, error: queued.declined ? "This website is already being analysed" : queued.error };
  return { ok: true };
}
