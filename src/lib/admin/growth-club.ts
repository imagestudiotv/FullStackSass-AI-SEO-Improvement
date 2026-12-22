"use server";

import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { queueJob } from "@/inngest/send";
import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { CLUB_BACKFILL_EVENT, FORCE_NOFOLLOW_CONTROL_KEY, MULTI_PHOTO_CONTROL_KEY } from "@/lib/club/config";
import { listRecentPostsAdmin, listReportedPosts, setPostRemoved } from "@/lib/club/feed";
import { onPostRemoved } from "@/lib/club/engage-hooks";
import { onContributionChanged } from "@/lib/points/hooks";
import { listReportedMessages } from "@/lib/club/messages";
import { TEAM_COMMENTS_CONTROL_KEY } from "@/lib/club/team-comment-rules";
import { listRemovedProfiles, removeClubProfile, restoreClubProfile } from "@/lib/club/profiles";
import { db } from "@/lib/db";
import { clubProfiles, platformControls } from "@/lib/db/schema";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club (docs/network.md): the switch that forces every
 * Network link to nofollow (Daniel, 2026-12-04: Google link-scheme risk;
 * a platform_controls row, a missing row is OFF), reported posts and
 * messages, removing a post, and the button that creates the profiles of
 * existing websites (the club-backfill job). Every change is audited.
 */

export async function getGrowthClubAdmin() {
  await requireAdmin();
  const [control] = await db.select().from(platformControls).where(eq(platformControls.key, FORCE_NOFOLLOW_CONTROL_KEY)).limit(1);
  const [multiPhoto] = await db.select().from(platformControls).where(eq(platformControls.key, MULTI_PHOTO_CONTROL_KEY)).limit(1);
  const [teamComments] = await db.select().from(platformControls).where(eq(platformControls.key, TEAM_COMMENTS_CONTROL_KEY)).limit(1);
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      visible: sql<number>`count(*) filter (where ${clubProfiles.visibility} = 'visible')::int`,
      dofollow: sql<number>`count(*) filter (where ${clubProfiles.dofollowSource} <> 'none')::int`,
      paid: sql<number>`count(*) filter (where ${clubProfiles.dofollowSource} = 'plan')::int`,
      badge: sql<number>`count(*) filter (where ${clubProfiles.dofollowSource} = 'badge')::int`,
      removed: sql<number>`count(*) filter (where ${clubProfiles.visibility} = 'removed')::int`,
    })
    .from(clubProfiles);
  const [emailed] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(clubProfiles)
    .where(and(isNotNull(clubProfiles.organizationId), isNull(clubProfiles.hideEmailSentAt)));
  const [reportedPosts, reportedMessages, recentPosts, removedProfiles] = await Promise.all([listReportedPosts(), listReportedMessages(), listRecentPostsAdmin(), listRemovedProfiles()]);
  return {
    forceNofollow: control?.enabled ?? false,
    updatedBy: control?.updatedBy ?? null,
    updatedAt: control?.updatedAt ?? null,
    multiPhoto: { enabled: multiPhoto?.enabled ?? false, updatedBy: multiPhoto?.updatedBy ?? null, updatedAt: multiPhoto?.updatedAt ?? null },
    teamComments: { enabled: teamComments?.enabled ?? false, updatedBy: teamComments?.updatedBy ?? null, updatedAt: teamComments?.updatedAt ?? null },
    counts: {
      total: Number(counts?.total ?? 0),
      visible: Number(counts?.visible ?? 0),
      dofollow: Number(counts?.dofollow ?? 0),
      paid: Number(counts?.paid ?? 0),
      badge: Number(counts?.badge ?? 0),
      removed: Number(counts?.removed ?? 0),
      notEmailed: Number(emailed?.n ?? 0),
    },
    reportedPosts,
    reportedMessages,
    recentPosts,
    removedProfiles,
  };
}

/**
 * Takes a spam profile out of the Network, or puts it back (Daniel,
 * 2026-12-08: an X on the directory "if we find some spammy insertions").
 * Removed = gone from every list, the feed, search, the sitemap and
 * /@handle; Restore makes it visible again. Audited.
 */
export async function setClubProfileRemoved(profileId: string, removed: boolean): Promise<ActionResult<{ removed: boolean }>> {
  const admin = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(String(profileId))) return { ok: false, error: "Unknown profile" };
  const done = await db.transaction(async (tx) => {
    const changed = removed === true ? await removeClubProfile(profileId, admin.email, tx) : await restoreClubProfile(profileId, tx);
    if (!changed) return false;
    const [row] = await tx.select({ handle: clubProfiles.handle }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: removed ? "club.profile_removed" : "club.profile_restored",
        targetType: "club_profile",
        targetId: profileId,
        summary: removed ? `Removed the Network profile @${row?.handle ?? profileId}` : `Restored the Network profile @${row?.handle ?? profileId}`,
        detail: { profileId, handle: row?.handle ?? null },
      },
      tx,
    );
    return true;
  });
  if (!done) return { ok: false, error: removed ? "This profile is already removed." : "This profile is not removed." };
  revalidatePath("/admin/growth-club");
  revalidatePath("/network", "layout");
  revalidatePath("/network-in-app", "layout");
  return { ok: true, data: { removed: removed === true } };
}

/** The one switch: every Network link nofollow (on), or each profile's own state (off). */
export async function setForceNofollow(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: FORCE_NOFOLLOW_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: FORCE_NOFOLLOW_CONTROL_KEY,
        summary: on ? "Forced every Network link to nofollow" : "Network links follow each profile's plan, purchase or badge again",
        detail: { key: FORCE_NOFOLLOW_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { enabled: on } };
}

/** Several photos per post (up to 10, Daniel 12 Dec 2026) on, or one photo (off, the default). */
export async function setMultiPhoto(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: MULTI_PHOTO_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: MULTI_PHOTO_CONTROL_KEY,
        summary: on ? "Network posts can carry up to 10 photos" : "Network posts carry one photo again",
        detail: { key: MULTI_PHOTO_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { enabled: on } };
}

/**
 * The team profiles' automatic comments on new posts (Daniel, 22 Dec 2026;
 * lib/club/team-comments.ts): off by default. Each post's run asks again at
 * every step, so turning it off stops the runs under way.
 */
export async function setTeamComments(enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key: TEAM_COMMENTS_CONTROL_KEY, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: TEAM_COMMENTS_CONTROL_KEY,
        summary: on ? "The team profiles comment automatically on new Network posts" : "The team profiles no longer comment automatically on new Network posts",
        detail: { key: TEAM_COMMENTS_CONTROL_KEY, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { enabled: on } };
}

export async function setClubPostRemoved(postId: string, removed: boolean): Promise<ActionResult<{ removed: boolean }>> {
  const admin = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(String(postId))) return { ok: false, error: "Unknown post" };
  const done = await db.transaction(async (tx) => {
    const changed = await setPostRemoved(postId, removed === true, admin.email, tx);
    if (!changed) return false;
    // Network wave 2: the upvote reputation a removed post earned goes (restoring does not give it back).
    if (removed === true) await onPostRemoved(postId, tx);
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: removed ? "club.post_removed" : "club.post_restored",
        targetType: "club_post",
        targetId: postId,
        summary: removed ? "Removed a Network post" : "Restored a Network post",
        detail: { postId },
      },
      tx,
    );
    return true;
  });
  if (!done) return { ok: false, error: "Unknown post" };
  // The points of the day it was written on go, or come back (lib/points).
  await onContributionChanged("post", postId);
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { removed: removed === true } };
}

/**
 * Creates the profiles of every existing listable website (and emails each
 * workspace once, through the lifecycle switch): queues the club-backfill
 * job, which is idempotent - pressing twice creates nothing twice.
 */
export async function requestClubBackfill(): Promise<ActionResult<{ queued: boolean }>> {
  const admin = await requireAdmin();
  const queued = await queueJob({ name: CLUB_BACKFILL_EVENT, data: { requestedBy: admin.email } });
  await recordAdminAction({
    actorEmail: admin.email,
    action: "club.backfill_requested",
    targetType: "platform_control",
    targetId: "club_backfill",
    summary: "Queued the Network profiles for existing websites",
    detail: { queued },
  });
  return queued ? { ok: true, data: { queued } } : { ok: false, error: "The job could not be queued. Try again." };
}
