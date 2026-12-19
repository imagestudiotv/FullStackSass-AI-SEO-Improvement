"use server";

import { desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { impactProjects, platformControls } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

import { IMPACT_CONTROL_KEY } from "./config";
import { isMissingImpactSchema } from "./schema-missing";

/**
 * Admin -> Impact (docs/impact.md): the switch that opens /impact/* and
 * /network/impact to everybody (a platform_controls row; a missing row is
 * OFF), and the newest projects. Every change is audited.
 */
export async function getImpactAdmin() {
  await requireAdmin();
  const [control] = await db.select().from(platformControls).where(eq(platformControls.key, IMPACT_CONTROL_KEY)).limit(1);
  const switchState = { enabled: control?.enabled ?? false, updatedBy: control?.updatedBy ?? null, updatedAt: control?.updatedAt ?? null };
  try {
    const projects = await db
      .select({ id: impactProjects.id, name: impactProjects.name, slug: impactProjects.slug, visibility: impactProjects.visibility, isSample: impactProjects.isSample, createdAt: impactProjects.createdAt })
      .from(impactProjects)
      .where(isNull(impactProjects.removedAt))
      .orderBy(desc(impactProjects.createdAt))
      .limit(50);
    return { switch: switchState, projects, ready: true };
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return { switch: switchState, projects: [], ready: false };
  }
}

export async function setImpactPublic(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: IMPACT_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: IMPACT_CONTROL_KEY,
        summary: on ? "RepGet Impact's public reports are open to everybody" : "RepGet Impact's public reports are only for administrators again",
        detail: { key: IMPACT_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/impact");
  // The prebuilt public pages carry the menus of their last build (lib/impact/menu.ts).
  revalidatePath("/", "layout");
  return { ok: true, data: { enabled: on } };
}
