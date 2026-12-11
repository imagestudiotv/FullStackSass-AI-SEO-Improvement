"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { dismissedKey, openFailedAnalyses } from "@/lib/admin/failed-analysis";
import { requireAdmin } from "@/lib/admin/guard";
import { isUuid } from "@/lib/blog/engagement";
import { db } from "@/lib/db";
import { creditSettings, websites } from "@/lib/db/schema";
import { requeueWebsiteAnalysis } from "@/lib/websites/reanalyze";

/**
 * Admin -> Websites: what to do with a failed site analysis (client,
 * 2026-12-04, lib/admin/failed-analysis.ts). Administrators only, audited.
 */

type Answer = { ok: true } | { ok: false; error: string };

async function failedSite(websiteId: string) {
  if (!isUuid(websiteId)) return null;
  const [site] = await db
    .select({ id: websites.id, domain: websites.domain, status: websites.status, organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  return site ?? null;
}

function refresh() {
  revalidatePath("/admin/websites");
  revalidatePath("/admin");
}

/**
 * Runs the site analysis again - the same job and the same quotas as the
 * customer's own "Try again" (lib/websites/reanalyze.ts), billed to the
 * website's workspace. The failure stops counting at once (the website is
 * "pending"); if the new run fails too, it counts again.
 */
export async function retryWebsiteAnalysis(websiteId: string): Promise<Answer> {
  const admin = await requireAdmin();
  const site = await failedSite(websiteId);
  if (!site) return { ok: false, error: "This website no longer exists." };
  const queued = await requeueWebsiteAnalysis(site);
  if (!queued.ok) return queued;
  await recordAdminAction({
    actorEmail: admin.email,
    action: "website.analysis_retried",
    targetType: "website",
    targetId: site.id,
    organizationId: site.organizationId,
    summary: `Retried the site analysis of ${site.domain} (was ${site.status})`,
    detail: { before: site.status },
  });
  refresh();
  return { ok: true };
}

/**
 * Stops this failure counting in the admin menu's badge, its notice and the
 * overview, without touching the website or its customer. Only a website
 * whose analysis failed; a later failure counts again.
 */
export async function dismissFailedAnalysis(websiteId: string): Promise<Answer> {
  const admin = await requireAdmin();
  const site = await failedSite(websiteId);
  if (!site) return { ok: false, error: "This website no longer exists." };
  if (site.status !== "failed") return { ok: false, error: `The analysis of ${site.domain} has not failed (it is ${site.status}).` };
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(creditSettings)
      .values({ key: dismissedKey(site.id), value: 1, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: creditSettings.key, set: { value: 1, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "website.analysis_failure_dismissed",
        targetType: "website",
        targetId: site.id,
        organizationId: site.organizationId,
        summary: `Dismissed the failed analysis of ${site.domain}`,
      },
      tx,
    );
  });
  refresh();
  return { ok: true };
}

/**
 * Every open failed analysis dismissed at once (Daniel, 2026-12-11: "Delete
 * this error from the dashboard so the notification disappears") - the
 * Dismiss button in the Websites notice and on the overview. The same as
 * Dismiss on each one: the websites are not touched, and a later failure
 * counts again.
 */
export async function dismissAllFailedAnalyses(): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const open = await openFailedAnalyses(500);
  if (open.length === 0) return { ok: true, count: 0 };
  const sites = await db
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId })
    .from(websites)
    .where(inArray(websites.id, open.map((site) => site.id)));
  const now = new Date();
  await db.transaction(async (tx) => {
    for (const site of sites) {
      await tx
        .insert(creditSettings)
        .values({ key: dismissedKey(site.id), value: 1, updatedBy: admin.email, updatedAt: now })
        .onConflictDoUpdate({ target: creditSettings.key, set: { value: 1, updatedBy: admin.email, updatedAt: now } });
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: "website.analysis_failure_dismissed",
          targetType: "website",
          targetId: site.id,
          organizationId: site.organizationId,
          summary: `Dismissed the failed analysis of ${site.domain}`,
        },
        tx,
      );
    }
  });
  refresh();
  return { ok: true, count: sites.length };
}
