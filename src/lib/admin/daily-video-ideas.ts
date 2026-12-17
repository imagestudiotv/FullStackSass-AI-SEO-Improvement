"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import { DAILY_VIDEO_IDEAS_CONTROL_KEY } from "@/lib/video/daily-ideas";
import type { ActionResult } from "@/lib/websites/actions";

/** Admin -> Social posting -> "Daily video ideas" (lib/video/daily-ideas.ts). OFF until an administrator turns it on. */

export type DailyVideoIdeasControl = { enabled: boolean; updatedBy: string | null; updatedAt: Date | null };

export async function getDailyVideoIdeasControl(): Promise<DailyVideoIdeasControl> {
  await requireAdmin();
  const [row] = await db
    .select({ enabled: platformControls.enabled, updatedBy: platformControls.updatedBy, updatedAt: platformControls.updatedAt })
    .from(platformControls)
    .where(eq(platformControls.key, DAILY_VIDEO_IDEAS_CONTROL_KEY))
    .limit(1);
  return { enabled: row?.enabled === true, updatedBy: row?.updatedBy ?? null, updatedAt: row?.updatedAt ?? null };
}

export async function setDailyVideoIdeas(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: DAILY_VIDEO_IDEAS_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: DAILY_VIDEO_IDEAS_CONTROL_KEY,
        summary: `Turned daily video ideas ${on ? "on" : "off"}`,
        detail: { key: DAILY_VIDEO_IDEAS_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/social-posting");
  return { ok: true, data: { enabled: on } };
}
