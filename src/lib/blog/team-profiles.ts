import "server-only";

import { asc, eq } from "drizzle-orm";

import { db, isDatabaseConfigured } from "@/lib/db";
import { blogProfiles, platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import type { TeamBadgeRole } from "@/lib/i18n/blog-page-blocks";

/**
 * RepGet's own profiles on the blog (Daniel, 2026-12-02, ticket point 10:
 * "automatic upvotes from repget, Dumitru Culiuc and image studio profiles,
 * also one automatic comment from [each] ... and automatic upvotes to the
 * comments"; then the same day: no extra emails - all of them run from ONE
 * agency account, like LinkedIn pages).
 *
 * THE PROFILES: rows of blog_profiles (Admin -> Blog -> Blog profiles,
 * lib/admin/blog-profiles.ts; first created by
 * scripts/ops/blog-profiles-2026-12-02.mjs). Each has its own name, picture,
 * link and label ("team" -> "RepGet team", "partner" -> "Partner",
 * TEAM_BADGE_COPY) and acts AS its owner account: its upvotes and comments
 * are rows with user_id = the owner and profile_id = the profile. The
 * owner's own upvotes and comments are the rows without a profile_id, so
 * the owner can still upvote and comment as themself.
 *
 * THE SWITCH: platform_controls "blog_team_engagement" (Admin -> Blog ->
 * Blog profiles). A missing row is OFF. Nothing is scheduled unless it is on
 * AND at least one profile is active.
 */

export const TEAM_ENGAGEMENT_CONTROL_KEY = "blog_team_engagement";

/** At most this many profiles take part in one post's engagement. */
export const MAX_ENGAGING_PROFILES = 10;

/** A profile as the engagement job acts with it. */
export type TeamProfile = {
  profileId: string;
  /** The account it acts as (blog_profiles.owner_user_id). */
  ownerUserId: string;
  name: string;
  role: TeamBadgeRole;
};

/** Whether an administrator has switched the automatic engagement on. A missing row is off. */
export async function teamEngagementEnabled(executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ enabled: platformControls.enabled })
    .from(platformControls)
    .where(eq(platformControls.key, TEAM_ENGAGEMENT_CONTROL_KEY))
    .limit(1);
  return row?.enabled ?? false;
}

/** The active profiles, in their order (then name), at most MAX_ENGAGING_PROFILES. */
export async function activeTeamProfiles(executor: Executor = db): Promise<TeamProfile[]> {
  const rows = await executor
    .select({ id: blogProfiles.id, ownerUserId: blogProfiles.ownerUserId, name: blogProfiles.name, role: blogProfiles.role })
    .from(blogProfiles)
    .where(eq(blogProfiles.active, true))
    .orderBy(asc(blogProfiles.sortOrder), asc(blogProfiles.name), asc(blogProfiles.id))
    .limit(MAX_ENGAGING_PROFILES);
  return rows.map((row) => ({
    profileId: row.id,
    ownerUserId: row.ownerUserId,
    name: row.name.trim().replace(/\s+/g, " ") || "RepGet",
    role: row.role === "partner" ? "partner" : "team",
  }));
}

/**
 * The profiles that engage with a new post: the active ones while the switch
 * is on, else none. Empty with no database.
 */
export async function engagingTeamProfiles(): Promise<TeamProfile[]> {
  if (!isDatabaseConfigured()) return [];
  if (!(await teamEngagementEnabled())) return [];
  return activeTeamProfiles();
}
