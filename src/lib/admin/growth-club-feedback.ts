"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { listReportedFeedback, setFeedbackRemoved } from "@/lib/club/feedback";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club: reported profile feedback (the profile's Feedback
 * tab). It stays live until an administrator removes it; it can be
 * restored. Audited like comment removals.
 */

export async function getReportedFeedback() {
  await requireAdmin();
  try {
    return await listReportedFeedback();
  } catch (error) {
    // Before the profile stream's migration is applied.
    if (isMissingClubSchema(error)) return [];
    throw error;
  }
}

export async function setClubFeedbackRemoved(feedbackId: string, removed: boolean): Promise<ActionResult<{ removed: boolean }>> {
  const admin = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(String(feedbackId))) return { ok: false, error: "Unknown feedback" };
  const done = await db.transaction(async (tx) => {
    const changed = await setFeedbackRemoved(feedbackId, removed === true, admin.email, tx);
    if (!changed) return false;
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: removed ? "club.feedback_removed" : "club.feedback_restored",
        targetType: "club_profile_feedback",
        targetId: feedbackId,
        summary: removed ? "Removed Network profile feedback" : "Restored Network profile feedback",
        detail: { feedbackId },
      },
      tx,
    );
    return true;
  });
  if (!done) return { ok: false, error: "Unknown feedback" };
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { removed: removed === true } };
}
