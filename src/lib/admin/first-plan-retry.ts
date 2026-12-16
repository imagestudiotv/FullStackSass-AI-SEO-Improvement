"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { isUuid } from "@/lib/blog/engagement";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { planFirstIfDue, researchRuns, type FirstPlanOutcome } from "@/lib/keywords/first-plan";

/** Why "Try again" started nothing, in an administrator's words. */
const REFUSED: Record<Exclude<FirstPlanOutcome, "queued" | "running">, string> = {
  not_ready: "Its analysis has not finished, or it failed. Retry the analysis first.",
  not_entitled: "It has no active plan, so nothing may be researched for it.",
  agency: "It belongs to an agency workspace: its content plan is started by hand.",
  already_planned: "It has an article, or a topic still to be written.",
  waiting: "The next try is due later.",
  gave_up: "The research gave up on it.",
  paused: "Free's AI budget is used up for now. Try again when it renews.",
  limited: "Its research ran too often in the last hour. Try again in an hour.",
  awaiting_answers: "The customer was just asked two short questions about the business. Try again in a few minutes.",
};

/**
 * Admin -> Websites "Try again", for a website whose first content plan gave
 * up, was never made, or has no topic left (first-article-status.ts, action
 * "retry_plan"), once the cause is corrected: ONE more research run
 * (planFirstIfDue, byAdmin). It takes no article from the customer's plan, the
 * attempts made stay counted, and the plan, Free's AI budget and the hourly
 * research limits apply. Pressed again while the run goes: nothing new starts.
 */
export async function retryFirstPlan(
  websiteId: string,
): Promise<{ ok: true; data: { started: boolean } } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  const [site] = isUuid(websiteId)
    ? await db.select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId }).from(websites).where(eq(websites.id, websiteId)).limit(1)
    : [];
  if (!site) return { ok: false, error: "This website no longer exists." };

  const before = await researchRuns(site.id);
  const outcome = await planFirstIfDue(site.id, new Date(), { byAdmin: true });
  if (outcome === "running") return { ok: true, data: { started: false } };
  if (outcome !== "queued") return { ok: false, error: REFUSED[outcome] };

  await recordAdminAction({
    actorEmail: admin.email,
    action: "website.first_plan_retried",
    targetType: "website",
    targetId: site.id,
    organizationId: site.organizationId,
    summary: `Started the first content plan of ${site.domain} again (${before.spent} ${before.spent === 1 ? "try" : "tries"} before)`,
    detail: { attemptsBefore: before.spent },
  });
  revalidatePath("/admin/websites");
  return { ok: true, data: { started: true } };
}
