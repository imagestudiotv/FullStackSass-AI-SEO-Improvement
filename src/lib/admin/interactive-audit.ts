"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { INTERACTIVE_AUDIT_CONTROL_KEY } from "@/lib/audit/interactive/switch";
import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Free tools -> "Interactive audit" (Dec 12 ticket): the switch
 * between the classic free audit and the interactive one (live scan,
 * category report, locked findings, share links). A platform_controls row;
 * a missing row is OFF. Every change is audited.
 */

export type InteractiveAuditControl = { enabled: boolean; updatedBy: string | null; updatedAt: Date | null };

export async function getInteractiveAuditControl(): Promise<InteractiveAuditControl> {
  await requireAdmin();
  const [row] = await db
    .select({ enabled: platformControls.enabled, updatedBy: platformControls.updatedBy, updatedAt: platformControls.updatedAt })
    .from(platformControls)
    .where(eq(platformControls.key, INTERACTIVE_AUDIT_CONTROL_KEY))
    .limit(1);
  return { enabled: row?.enabled ?? false, updatedBy: row?.updatedBy ?? null, updatedAt: row?.updatedAt ?? null };
}

export async function setInteractiveAudit(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: INTERACTIVE_AUDIT_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: INTERACTIVE_AUDIT_CONTROL_KEY,
        summary: on ? "Turned the interactive audit on" : "Turned the interactive audit off (classic free audit)",
        detail: { key: INTERACTIVE_AUDIT_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/free-tools");
  return { ok: true, data: { enabled: on } };
}
