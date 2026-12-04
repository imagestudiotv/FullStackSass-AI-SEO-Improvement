"use server";

import { and, asc, count, eq, isNotNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { isUuid } from "@/lib/blog/engagement";
import { cleanProfileFields, type ProfileFieldsInput } from "@/lib/blog/profile-fields";
import { isUniqueViolation } from "@/lib/blog/post-fields";
import { TEAM_ENGAGEMENT_CONTROL_KEY } from "@/lib/blog/team-profiles";
import { db } from "@/lib/db";
import { user } from "@/lib/db/auth-tables";
import { blogComments, blogProfiles, platformControls } from "@/lib/db/schema";
import type { TeamBadgeRole } from "@/lib/i18n/blog-page-blocks";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Blog -> Blog profiles (Daniel, 2026-12-02): RepGet's own profiles
 * on the blog - RepGet, Dumitru Culiuc, Image Studio - all run from one
 * owner account, like LinkedIn pages (lib/blog/team-profiles.ts), and the
 * switch for their automatic upvotes and comments on new posts
 * (lib/blog/team-engagement.ts). The switch is a platform_controls row like
 * the lifecycle emails' (lib/admin/emails.ts): a missing row is OFF. Every
 * change is in the admin audit log.
 *
 * Profiles are switched off, not deleted here: deleting one would delete
 * every upvote and comment it gave (the rows cascade).
 */

export type AdminBlogProfile = {
  id: string;
  name: string;
  slug: string;
  role: TeamBadgeRole;
  /** Its comments say "RepGet Founder" instead of the role's label. */
  founder: boolean;
  pictureUrl: string | null;
  linkUrl: string | null;
  sortOrder: number;
  active: boolean;
  ownerEmail: string;
  /** Its comments on the blog, shown or not. */
  comments: number;
};

export type BlogProfilesAdmin = {
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: Date | null;
  profiles: AdminBlogProfile[];
  /** The signed-in administrator: a new profile's owner unless another account is given. */
  adminEmail: string;
};

export async function getBlogProfilesAdmin(): Promise<BlogProfilesAdmin> {
  const admin = await requireAdmin();
  const commentCounts = db
    .select({ profileId: blogComments.profileId, n: count().as("n") })
    .from(blogComments)
    .where(isNotNull(blogComments.profileId))
    .groupBy(blogComments.profileId)
    .as("profile_comments");
  const [[control], rows] = await Promise.all([
    db.select().from(platformControls).where(eq(platformControls.key, TEAM_ENGAGEMENT_CONTROL_KEY)).limit(1),
    db
      .select({
        id: blogProfiles.id,
        name: blogProfiles.name,
        slug: blogProfiles.slug,
        role: blogProfiles.role,
        founder: blogProfiles.founder,
        pictureUrl: blogProfiles.pictureUrl,
        linkUrl: blogProfiles.linkUrl,
        sortOrder: blogProfiles.sortOrder,
        active: blogProfiles.active,
        ownerEmail: user.email,
        comments: sql<number>`coalesce(${commentCounts.n}, 0)::int`,
      })
      .from(blogProfiles)
      .innerJoin(user, eq(user.id, blogProfiles.ownerUserId))
      .leftJoin(commentCounts, eq(commentCounts.profileId, blogProfiles.id))
      .orderBy(asc(blogProfiles.sortOrder), asc(blogProfiles.name), asc(blogProfiles.id)),
  ]);
  return {
    enabled: control?.enabled ?? false,
    updatedBy: control?.updatedBy ?? null,
    updatedAt: control?.updatedAt ?? null,
    adminEmail: admin.email,
    profiles: rows.map((row) => ({ ...row, role: row.role === "partner" ? "partner" : "team", comments: Number(row.comments) })),
  };
}

export type BlogProfileInput = ProfileFieldsInput & {
  /** Absent for a new profile. */
  id?: string;
  /** The account it acts as; empty = the signed-in administrator's. */
  ownerEmail?: string;
};

/** Adds a profile (no id) or saves one. */
export async function saveBlogProfile(input: BlogProfileInput): Promise<ActionResult<{ id: string }>> {
  const admin = await requireAdmin();
  const checked = cleanProfileFields(input ?? {});
  if (!checked.ok) return { ok: false, error: checked.error };
  const fields = checked.fields;
  const id = input?.id ? String(input.id) : null;
  if (id !== null && !isUuid(id)) return { ok: false, error: "Profile not found" };
  const ownerEmail = String(input?.ownerEmail ?? "").trim().toLowerCase() || admin.email.toLowerCase();
  const [owner] = await db
    .select({ id: user.id })
    .from(user)
    .where(sql`lower(${user.email}) = ${ownerEmail}`)
    .limit(1);
  if (!owner) return { ok: false, error: `No account uses ${ownerEmail}. The owner must be an existing account (no account is ever created here).` };

  try {
    const result = await db.transaction(async (tx): Promise<{ ok: false; error: string } | { ok: true; id: string }> => {
      const [taken] = await tx
        .select({ id: blogProfiles.id })
        .from(blogProfiles)
        .where(id ? and(eq(blogProfiles.slug, fields.slug), ne(blogProfiles.id, id)) : eq(blogProfiles.slug, fields.slug))
        .limit(1);
      if (taken) return { ok: false, error: `Another profile already uses the address name "${fields.slug}"` };
      const values = { ...fields, ownerUserId: owner.id };
      let savedId: string;
      if (id) {
        const [saved] = await tx.update(blogProfiles).set(values).where(eq(blogProfiles.id, id)).returning({ id: blogProfiles.id });
        if (!saved) return { ok: false, error: "Profile not found" };
        savedId = saved.id;
      } else {
        const [created] = await tx.insert(blogProfiles).values(values).returning({ id: blogProfiles.id });
        savedId = created.id;
      }
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: id ? "blog.profile_saved" : "blog.profile_created",
          targetType: "blog_profile",
          targetId: savedId,
          summary: `${id ? "Saved" : "Added"} the blog profile "${fields.name}"${fields.active ? "" : " (off)"}`,
          detail: { ...fields, ownerEmail },
        },
        tx,
      );
      return { ok: true, id: savedId };
    });
    if (!result.ok) return result;
    revalidatePath("/admin/blog/profiles");
    return { ok: true, data: { id: result.id } };
  } catch (error) {
    // Two saves at once took the same address name.
    if (isUniqueViolation(error)) return { ok: false, error: `Another profile already uses the address name "${fields.slug}"` };
    throw error;
  }
}

/** Turns the profiles' automatic upvotes and comments on new posts on or off. */
export async function setBlogTeamEngagement(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: TEAM_ENGAGEMENT_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: TEAM_ENGAGEMENT_CONTROL_KEY,
        summary: on ? "Turned the blog profiles' automatic engagement on" : "Turned the blog profiles' automatic engagement off",
        detail: { key: TEAM_ENGAGEMENT_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/blog/profiles");
  return { ok: true, data: { enabled: on } };
}
