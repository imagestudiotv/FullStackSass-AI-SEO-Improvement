"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { listReportedComments, setCommentRemoved } from "@/lib/club/comments";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { db } from "@/lib/db";
import { onContributionChanged } from "@/lib/points/hooks";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club, Network wave 2: reported comments (they stay live
 * until an administrator removes one; it can be restored). Audited like
 * post removals.
 */

export async function getReportedComments() {
  await requireAdmin();
  try {
    return await listReportedComments();
  } catch (error) {
    if (isMissingClubSchema(error)) return [];
    throw error;
  }
}

export async function setClubCommentRemoved(commentId: string, removed: boolean): Promise<ActionResult<{ removed: boolean }>> {
  const admin = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(String(commentId))) return { ok: false, error: "Unknown comment" };
  const done = await db.transaction(async (tx) => {
    const changed = await setCommentRemoved(commentId, removed === true, admin.email, tx);
    if (!changed) return false;
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: removed ? "club.comment_removed" : "club.comment_restored",
        targetType: "club_comment",
        targetId: commentId,
        summary: removed ? "Removed a Network comment" : "Restored a Network comment",
        detail: { commentId },
      },
      tx,
    );
    return true;
  });
  if (!done) return { ok: false, error: "Unknown comment" };
  // The points of the day it was written on go, or come back (lib/points).
  await onContributionChanged("comment", commentId);
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { removed: removed === true } };
}
