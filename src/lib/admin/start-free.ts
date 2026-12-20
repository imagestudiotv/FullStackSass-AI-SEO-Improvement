"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { planFirstIfDue } from "@/lib/keywords/first-plan";
import { startFreeAutomatically, type AutoFreeOutcome } from "@/lib/plans/auto-free";

/** Why "Start Free now" did not start, in an administrator's words. */
const REFUSED: Partial<Record<AutoFreeOutcome, string>> = {
  already_free: "It is on Free already.",
  not_found: "This website no longer exists.",
  not_ready: "Its analysis has not finished (or failed), so there is nothing to plan yet.",
  agency: "It belongs to an agency workspace.",
  has_subscription: "It has (or had) a subscription of its own.",
  paying: "A checkout was opened for it in the last hour: the customer is paying.",
  platform_domain: "It is a platform's own address (shopify.com, a myshopify.com store...).",
  other_website: "Its workspace already has another website on Free (one Free website per workspace).",
  domain_taken: "Another workspace already has Free for this domain.",
  full: "The Free plan is full (Admin -> Free plan launch).",
  closed: "The Free plan is closed for new customers since 19 December 2026. Give the website a free Grow period instead (Admin -> Free Grow), or the customer starts a plan with its free trial.",
  has_plan: "It has a paid plan.",
};

/**
 * Admin -> Websites "Start Free now" (owner + Daniel, 2026-12-10): starts Free
 * for a website whose owner has not confirmed the email address, so its
 * content plan and first article follow without waiting for them.
 *
 * Only that check is skipped (startFreeAutomatically, byAdmin); every Free
 * rule stays, and the plan step still offers the paid plans next to it.
 * The content plan is asked for at once; when that cannot start right now
 * the every-10-minutes sweep (first-content-plan.ts) picks it up. Recorded
 * in the admin log.
 */
export async function adminStartFree(
  websiteId: string,
): Promise<{ ok: true; data: { planning: boolean } } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const [site] = await db
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return { ok: false, error: "This website no longer exists." };

  const outcome = await startFreeAutomatically(site.id, new Date(), { byAdmin: true });
  if (outcome !== "started") {
    return { ok: false, error: `Free was not started: ${REFUSED[outcome] ?? outcome}` };
  }

  await recordAdminAction({
    actorEmail: admin.email,
    action: "website.free_started_by_admin",
    targetType: "website",
    targetId: site.id,
    organizationId: site.organizationId,
    summary: `Started Free for ${site.domain} (owner's email not confirmed)`,
  });

  const plan = await planFirstIfDue(site.id).catch(() => null);
  revalidatePath("/admin/websites");
  return { ok: true, data: { planning: plan === "queued" } };
}
