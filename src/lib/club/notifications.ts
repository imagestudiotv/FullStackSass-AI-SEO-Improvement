import "server-only";

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { clubNotifications, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { NOTIFICATIONS_SHOWN } from "./engage-config";

/**
 * Notifications for a profile's owners (/network/notifications): upvotes on
 * posts, comments and replies, messages, level-ups, rewards, validated
 * referrals, a verified domain; and (the design's seeds) a new follower,
 * the welcome on a new profile, Network Pro switched on, a campaign
 * created, the weekly visibility report; feedback received on the profile,
 * a collaboration request and its confirmation, Contributor of the week.
 * A `dedupeKey` makes the same fact notify
 * once (an upvote toggled off and on, the same level reached again).
 * Writing one never fails the action that caused it.
 */

export type NotificationKind =
  | "post_upvote"
  | "comment"
  | "reply"
  | "message"
  | "level_up"
  | "reward"
  | "referral"
  | "verified"
  | "follow"
  | "welcome"
  | "pro_activated"
  | "campaign_created"
  | "weekly_report"
  // The gap build: feedback received on the profile, a collaboration asked for and confirmed, the weekly editorial award.
  | "feedback"
  | "collab_request"
  | "collab_confirmed"
  | "weekly_award"
  // The redesign (16 Dec 2026): a business asks to connect, or accepts.
  | "connection_request"
  | "connection_accepted"
  // A free Grow period ends in two days (19 Dec 2026, lib/points/reminders.ts).
  | "grow_ending"
  // A business mentioned the profile with @ in a post or a comment (22 Dec 2026, lib/club/mentions.ts).
  | "mention"
  // A business tagged the profile on its post (22 Dec 2026, lib/club/post-tags.ts).
  | "tag";

export async function notify(
  input: {
    profileId: string;
    kind: NotificationKind;
    actorProfileId?: string | null;
    postId?: string | null;
    data?: Record<string, string | number> | null;
    dedupeKey?: string | null;
    now?: Date;
  },
  executor: Executor = db,
): Promise<boolean> {
  if (input.actorProfileId && input.actorProfileId === input.profileId) return false;
  try {
    const rows = await executor
      .insert(clubNotifications)
      .values({
        profileId: input.profileId,
        kind: input.kind,
        actorProfileId: input.actorProfileId ?? null,
        postId: input.postId ?? null,
        data: input.data ?? null,
        dedupeKey: input.dedupeKey ?? null,
        createdAt: input.now ?? new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: clubNotifications.id });
    return rows.length > 0;
  } catch (error) {
    console.error("[club] notification not recorded", { kind: input.kind }, error);
    return false;
  }
}

export type NotificationView = {
  id: string;
  kind: NotificationKind;
  profileId: string;
  postId: string | null;
  data: Record<string, string | number>;
  createdAt: Date;
  read: boolean;
  actor: { handle: string; businessName: string; logoUrl: string | null } | null;
  /** The receiving profile's handle (for links to its own posts). */
  handle: string;
};

const actor = alias(clubProfiles, "actor");

/** The newest notifications of these profiles (the member's own). */
export async function listNotifications(
  profileIds: string[],
  options: { unreadOnly?: boolean; limit?: number } = {},
  executor: Executor = db,
): Promise<NotificationView[]> {
  if (profileIds.length === 0) return [];
  const rows = await executor
    .select({
      id: clubNotifications.id,
      kind: clubNotifications.kind,
      profileId: clubNotifications.profileId,
      postId: clubNotifications.postId,
      data: clubNotifications.data,
      createdAt: clubNotifications.createdAt,
      readAt: clubNotifications.readAt,
      handle: clubProfiles.handle,
      actorHandle: actor.handle,
      actorName: actor.businessName,
      actorLogo: actor.logoUrl,
    })
    .from(clubNotifications)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubNotifications.profileId))
    .leftJoin(actor, eq(actor.id, clubNotifications.actorProfileId))
    .where(and(inArray(clubNotifications.profileId, profileIds), options.unreadOnly ? isNull(clubNotifications.readAt) : undefined))
    .orderBy(desc(clubNotifications.createdAt), desc(clubNotifications.id))
    .limit(options.limit ?? NOTIFICATIONS_SHOWN);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as NotificationKind,
    profileId: row.profileId,
    postId: row.postId,
    data: row.data ?? {},
    createdAt: row.createdAt,
    read: row.readAt !== null,
    handle: row.handle,
    actor: row.actorHandle ? { handle: row.actorHandle, businessName: row.actorName ?? row.actorHandle, logoUrl: row.actorLogo ?? null } : null,
  }));
}

export async function unreadNotificationCount(profileIds: string[], executor: Executor = db): Promise<number> {
  if (profileIds.length === 0) return 0;
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubNotifications)
    .where(and(inArray(clubNotifications.profileId, profileIds), isNull(clubNotifications.readAt)));
  return Number(row?.n ?? 0);
}

/** Marks one (or, without `id`, every) unread notification of these profiles as read. */
export async function markNotificationsRead(profileIds: string[], id?: string | null, executor: Executor = db): Promise<number> {
  if (profileIds.length === 0) return 0;
  const rows = await executor
    .update(clubNotifications)
    .set({ readAt: new Date() })
    .where(and(inArray(clubNotifications.profileId, profileIds), isNull(clubNotifications.readAt), id ? eq(clubNotifications.id, id) : undefined))
    .returning({ id: clubNotifications.id });
  return rows.length;
}
