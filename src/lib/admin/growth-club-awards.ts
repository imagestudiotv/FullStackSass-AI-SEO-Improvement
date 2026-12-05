"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { grantEditorialAward, recentEditorialAwards } from "@/lib/club/collaborations";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club, "Contributor of the week" (design rpTaskList item 8,
 * "Editorial recognition for exceptional contributions."): an administrator
 * names one visible profile per week by its @handle; it earns +250
 * Reputation and the Top Contributor achievement. Audited.
 */

export async function getEditorialAwardsAdmin() {
  await requireAdmin();
  return recentEditorialAwards();
}

export async function grantClubEditorialAward(handle: string, note: string): Promise<ActionResult<{ week: string }>> {
  const admin = await requireAdmin();
  const result = await grantEditorialAward({ handle, note, adminEmail: admin.email });
  if (!result.ok) return { ok: false, error: result.error === "duplicate" ? "This profile already has this week's award" : "No visible profile has that handle" };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "club.editorial_award_granted",
    targetType: "club_profile",
    targetId: result.profileId,
    summary: `Contributor of the week ${result.week}`,
    detail: { week: result.week, note: String(note ?? "").slice(0, 500) },
  });
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { week: result.week } };
}
