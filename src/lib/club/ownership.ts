import "server-only";

import { and, asc, eq, inArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { blogProfiles, clubProfiles, member } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { defaultActing } from "./acting";

/**
 * Who may edit a profile and act as it (post, message, follow): the members
 * of its workspace (club_profiles.organization_id - the workspace that owns
 * the website), and for RepGet's own profiles the owner account of the blog
 * profile (blog_profiles.owner_user_id, the agency account). Someone invited
 * to work on one website is not a member of its workspace and does not speak
 * for the business.
 *
 * A profile an administrator removed (spam, lib/club/profiles.ts
 * removeClubProfile) is nobody's to act as until it is restored.
 */

const notRemoved = sql`${clubProfiles.visibility} <> 'removed'`;

export type OwnedProfile = {
  id: string;
  handle: string;
  businessName: string;
  logoUrl: string | null;
  visibility: "visible" | "hidden";
  websiteId: string | null;
  organizationId: string | null;
};

/** The profiles this account may act as, oldest first (the first is the one it acts as by default). */
export async function ownedProfiles(userId: string, executor: Executor = db): Promise<OwnedProfile[]> {
  const rows = await executor
    .select({
      id: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      visibility: clubProfiles.visibility,
      websiteId: clubProfiles.websiteId,
      organizationId: clubProfiles.organizationId,
    })
    .from(clubProfiles)
    .where(
      and(
        notRemoved,
        or(
          inArray(clubProfiles.organizationId, executor.select({ id: member.organizationId }).from(member).where(eq(member.userId, userId))),
          inArray(clubProfiles.blogProfileId, executor.select({ id: blogProfiles.id }).from(blogProfiles).where(eq(blogProfiles.ownerUserId, userId))),
        ),
      ),
    )
    .orderBy(sql`case when ${clubProfiles.visibility} = 'visible' then 0 else 1 end`, asc(clubProfiles.createdAt), asc(clubProfiles.id));
  return rows.map((row) => ({ ...row, visibility: row.visibility === "hidden" ? "hidden" : "visible" }));
}

/** Whether this account may act as this profile. */
export async function canActAs(userId: string, profileId: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(
      and(
        eq(clubProfiles.id, profileId),
        notRemoved,
        or(
          inArray(clubProfiles.organizationId, executor.select({ id: member.organizationId }).from(member).where(eq(member.userId, userId))),
          inArray(clubProfiles.blogProfileId, executor.select({ id: blogProfiles.id }).from(blogProfiles).where(eq(blogProfiles.ownerUserId, userId))),
        ),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/**
 * The profile this account acts as: the one asked for when it may, else the
 * one this request acts as (lib/club/acting-choice.ts: the Network
 * switcher's pick, the dashboard's selected website, the first visible);
 * null when it owns none.
 */
export async function actingProfile(userId: string, wanted: string | null | undefined, executor: Executor = db): Promise<OwnedProfile | null> {
  const owned = await ownedProfiles(userId, executor);
  if (owned.length === 0) return null;
  const asked = wanted ? owned.find((profile) => profile.id === wanted) : undefined;
  return asked ?? (await defaultActing(owned)) ?? owned[0];
}
