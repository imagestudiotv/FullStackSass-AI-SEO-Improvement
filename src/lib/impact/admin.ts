"use server";

import { desc, eq, ilike, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { impactProjects, impactPublications, member, organization, platformControls, user } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

import { IMPACT_CONTROL_KEY } from "./config";
import { isMissingImpactSchema } from "./schema-missing";

/**
 * Admin -> Impact (docs/impact.md): the switch that opens /impact/* and
 * /network/impact to everybody (a platform_controls row; a missing row is
 * OFF), and every project of every workspace: found by name, address or
 * owner, opened, taken down and put back, featured, marked as a sample.
 * Every change is audited.
 */
const PAGE_SIZE = 30;

export async function getImpactAdmin(filter: { query?: string; page?: number } = {}) {
  await requireAdmin();
  const query = (filter.query ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.trunc(filter.page ?? 1) || 1);
  const [control] = await db.select().from(platformControls).where(eq(platformControls.key, IMPACT_CONTROL_KEY)).limit(1);
  const switchState = { enabled: control?.enabled ?? false, updatedBy: control?.updatedBy ?? null, updatedAt: control?.updatedAt ?? null };
  try {
    const owner = sql`(select u.email from ${member} m join ${user} u on u.id = m.user_id where m.organization_id = ${impactProjects.organizationId} order by (m.role = 'owner') desc, m.created_at limit 1)`;
    const like = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    const found = query ? or(ilike(impactProjects.name, like), ilike(impactProjects.slug, like), ilike(impactProjects.preparedBy, like), ilike(organization.name, like), sql`${owner} ilike ${like}`) : undefined;
    const [[count], projects] = await Promise.all([
      db.select({ n: sql<number>`count(*)::int` }).from(impactProjects).innerJoin(organization, eq(organization.id, impactProjects.organizationId)).where(found),
      db
        .select({
          id: impactProjects.id,
          name: impactProjects.name,
          slug: impactProjects.slug,
          preparedBy: impactProjects.preparedBy,
          visibility: impactProjects.visibility,
          isSample: impactProjects.isSample,
          featured: impactProjects.featured,
          removedAt: impactProjects.removedAt,
          createdAt: impactProjects.createdAt,
          workspace: organization.name,
          owner: sql<string | null>`${owner}`,
          entered: sql<number>`(select count(*)::int from ${impactPublications} p where p.project_id = ${impactProjects.id} and p.approval = 'approved')`.mapWith(Number),
        })
        .from(impactProjects)
        .innerJoin(organization, eq(organization.id, impactProjects.organizationId))
        .where(found)
        .orderBy(desc(impactProjects.createdAt), desc(impactProjects.id))
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE),
    ]);
    const total = Number(count?.n ?? 0);
    return { switch: switchState, projects, total, page, pageSize: PAGE_SIZE, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), ready: true };
  } catch (error) {
    if (!isMissingImpactSchema(error)) throw error;
    return { switch: switchState, projects: [], total: 0, page: 1, pageSize: PAGE_SIZE, pages: 1, ready: false };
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

export type ProjectMark = "removed" | "featured" | "sample";

const MARKS = {
  removed: { on: ["impact.project_removed", "taken down: its public report answers 404"], off: ["impact.project_restored", "put back"] },
  featured: { on: ["impact.project_featured", "featured"], off: ["impact.project_featured", "no longer featured"] },
  sample: { on: ["impact.project_sample", "marked as a sample"], off: ["impact.project_sample", "no longer marked as a sample"] },
} as const;

/** Takes a project down or puts it back, features it, marks it as a sample. Its owner keeps it and can go on working on it. */
export async function markImpactProject(projectId: string, mark: ProjectMark, on: boolean): Promise<ActionResult<{ on: boolean }>> {
  const admin = await requireAdmin();
  if (!(mark in MARKS) || !/^[0-9a-f-]{36}$/i.test(projectId)) return { ok: false, error: "That project does not exist." };
  const value = on === true;
  const done = await db.transaction(async (tx) => {
    const [project] = await tx
      .update(impactProjects)
      .set(mark === "removed" ? { removedAt: value ? new Date() : null, removedBy: value ? admin.email : null } : mark === "featured" ? { featured: value } : { isSample: value })
      .where(eq(impactProjects.id, projectId))
      .returning({ name: impactProjects.name, organizationId: impactProjects.organizationId });
    if (!project) return false;
    const [action, words] = MARKS[mark][value ? "on" : "off"];
    await recordAdminAction({ actorEmail: admin.email, action, targetType: "impact_project", targetId: projectId, organizationId: project.organizationId, summary: `Impact project "${project.name}" ${words}` }, tx);
    return true;
  });
  if (!done) return { ok: false, error: "That project does not exist." };
  revalidatePath("/admin/impact", "layout");
  return { ok: true, data: { on: value } };
}
