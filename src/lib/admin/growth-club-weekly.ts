"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { clearWeeklyPick, recentWeeklyPicks, setWeeklyPick } from "@/lib/club/weekly-picks";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club, "Business of the week" (16 Dec 2026 ticket): an
 * administrator chooses one visible profile by its @handle for this week or
 * the next; choosing again replaces it. Audited.
 */

export async function getWeeklyPicksAdmin() {
  await requireAdmin();
  return recentWeeklyPicks();
}

export async function chooseBusinessOfTheWeek(handle: string, note: string, next: boolean): Promise<ActionResult<{ week: string; replaced: boolean }>> {
  const admin = await requireAdmin();
  const result = await setWeeklyPick({ handle, note, next: next === true, adminEmail: admin.email });
  if (!result.ok) return { ok: false, error: "No visible profile has that handle" };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "club.weekly_business_chosen",
    targetType: "club_profile",
    targetId: result.profileId,
    summary: `Business of the week ${result.week}`,
    detail: { week: result.week, replaced: result.replaced, note: String(note ?? "").slice(0, 300) },
  });
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { week: result.week, replaced: result.replaced } };
}

export async function clearBusinessOfTheWeek(week: string): Promise<ActionResult<{ week: string }>> {
  const admin = await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(week)) || !(await clearWeeklyPick(week))) return { ok: false, error: "That week has no business chosen" };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "club.weekly_business_cleared",
    targetType: "club_profile",
    targetId: week,
    summary: `Business of the week ${week} taken away`,
    detail: { week },
  });
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { week } };
}
