import "server-only";

import { and, desc, eq, gte, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubFollows, clubNotifications, clubPosts, clubPostUpvotes, clubProfiles, clubTeamGestures } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { FIRST_UPVOTE_MIN_AGE_MS, TEAM_FOLLOW, TEAM_POST_UPVOTE } from "./config";
import { listedProfileSql } from "./listing";
import { notify } from "./notifications";
import { sameAccountSql } from "./ownership";
import { teamUpvoters, utcDay } from "./upvotes";

/**
 * What RepGet's team profiles do by themselves besides the profile upvotes
 * (teamUpvoteRound): they follow every member profile and upvote every post
 * (Daniel, 2026-12-19; docs/network.md "RepGet's own profiles").
 *
 * - One per profile (or post) per UTC day, the team profiles in their order:
 *   the first when it is an hour old (the hourly job, `firstOnly`), the
 *   next ones from the daily job.
 * - Each once, ever: club_team_gestures keeps what was given, also after a
 *   person takes it back; a follow or an upvote given by hand counts too.
 * - What is older than a few days is caught up with a limited number per
 *   daily run (config.ts TEAM_FOLLOW, TEAM_POST_UPVOTE), the newest first.
 * - Marked `automatic` on the follow and the upvote: shown like any other,
 *   but no reputation, no streak, no achievement, no weight in any order.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

type TeamProfile = { id: string; ownerUserId: string };

export type TeamGestureOptions = {
  /** Only new ones with nothing given yet (the hourly job). */
  firstOnly?: boolean;
};

/** The team's visible Network profiles, in the order they act. */
async function teamProfiles(executor: Executor): Promise<TeamProfile[]> {
  const team = await teamUpvoters(executor);
  if (team.length === 0) return [];
  const rows = await executor
    .select({ id: clubProfiles.id, blogProfileId: clubProfiles.blogProfileId })
    .from(clubProfiles)
    .where(and(inArray(clubProfiles.blogProfileId, team.map((member) => member.id)), eq(clubProfiles.visibility, "visible")));
  return team.flatMap((member) => {
    const row = rows.find((profile) => profile.blogProfileId === member.id);
    return row ? [{ id: row.id, ownerUserId: member.ownerUserId }] : [];
  });
}

/** What was given so far, by target: which team profiles, and when the last automatic one was. */
class Given {
  private readonly byTarget = new Map<string, { team: Set<string>; last: number }>();

  add(targetId: string | null, teamProfileId: string | null, automaticAt?: Date): void {
    if (!targetId || !teamProfileId) return;
    const entry = this.byTarget.get(targetId) ?? { team: new Set<string>(), last: 0 };
    entry.team.add(teamProfileId);
    if (automaticAt) entry.last = Math.max(entry.last, automaticAt.getTime());
    this.byTarget.set(targetId, entry);
  }

  /** The next team profile for this target, or null: nothing left, or one was given today already. */
  next(target: { id: string; not?: string }, team: TeamProfile[], now: Date, firstOnly: boolean): TeamProfile | null {
    const entry = this.byTarget.get(target.id);
    if (entry && (firstOnly || entry.last >= Date.parse(`${utcDay(now)}T00:00:00Z`))) return null;
    return team.find((member) => member.id !== target.not && !entry?.team.has(member.id)) ?? null;
  }
}

/** The new ones first, then a limited number of the older ones; both lists come newest first. */
function takeTurns<T extends { createdAt: Date }>(due: T[], now: Date, limits: { newDays: number; newPerRun: number; catchUpPerRun: number }): T[] {
  const since = now.getTime() - limits.newDays * DAY_MS;
  const fresh = due.filter((item) => item.createdAt.getTime() >= since);
  const older = due.filter((item) => item.createdAt.getTime() < since);
  return [...fresh.slice(0, limits.newPerRun), ...older.slice(0, limits.catchUpPerRun)];
}

/** One round of team follows. Returns the profiles that got a follower. */
export async function teamFollowRound(now: Date = new Date(), executor: Executor = db, { firstOnly = false }: TeamGestureOptions = {}): Promise<string[]> {
  const team = await teamProfiles(executor);
  if (team.length === 0) return [];
  const teamIds = team.map((member) => member.id);
  const conditions: (SQL | undefined)[] = [
    eq(clubProfiles.visibility, "visible"),
    isNull(clubProfiles.blogProfileId),
    listedProfileSql,
    lte(clubProfiles.createdAt, new Date(now.getTime() - FIRST_UPVOTE_MIN_AGE_MS)),
  ];
  if (firstOnly) conditions.push(gte(clubProfiles.createdAt, new Date(now.getTime() - TEAM_FOLLOW.newDays * DAY_MS)));
  const candidates = await executor
    .select({ id: clubProfiles.id, createdAt: clubProfiles.createdAt })
    .from(clubProfiles)
    .where(and(...conditions))
    .orderBy(desc(clubProfiles.createdAt), desc(clubProfiles.id));
  if (candidates.length === 0) return [];
  const ids = candidates.map((row) => row.id);

  const given = new Given();
  for (const row of await executor.select().from(clubTeamGestures).where(and(inArray(clubTeamGestures.teamProfileId, teamIds), inArray(clubTeamGestures.profileId, ids)))) {
    given.add(row.profileId, row.teamProfileId, row.createdAt);
  }
  const byHand = await executor
    .select({ target: clubFollows.followedProfileId, by: clubFollows.followerProfileId })
    .from(clubFollows)
    .where(and(inArray(clubFollows.followerProfileId, teamIds), inArray(clubFollows.followedProfileId, ids)));
  // Followed by hand and unfollowed before this existed: the notification is what is left of it.
  const before = await executor
    .select({ target: clubNotifications.profileId, by: clubNotifications.actorProfileId })
    .from(clubNotifications)
    .where(and(eq(clubNotifications.kind, "follow"), inArray(clubNotifications.actorProfileId, teamIds), inArray(clubNotifications.profileId, ids)));
  for (const row of [...byHand, ...before]) given.add(row.target, row.by);
  // Never inside one account: the owner of a team profile does not follow their own businesses by themselves.
  for (const member of team) {
    const own = await executor
      .select({ id: clubProfiles.id })
      .from(clubProfiles)
      .where(and(inArray(clubProfiles.id, ids), sameAccountSql(sql`${member.id}::uuid`, sql`"club_profiles"."id"`)));
    for (const row of own) given.add(row.id, member.id);
  }

  const due = candidates.flatMap((row) => {
    const member = given.next(row, team, now, firstOnly);
    return member ? [{ ...row, member }] : [];
  });
  const followed: string[] = [];
  for (const { id, member } of takeTurns(due, now, TEAM_FOLLOW)) {
    const on = await executor.transaction(async (tx) => {
      const [first] = await tx.insert(clubTeamGestures).values({ teamProfileId: member.id, profileId: id, createdAt: now }).onConflictDoNothing().returning({ id: clubTeamGestures.id });
      if (!first) return false;
      const [follow] = await tx
        .insert(clubFollows)
        .values({ followerProfileId: member.id, followedProfileId: id, automatic: true, createdAt: now })
        .onConflictDoNothing()
        .returning({ id: clubFollows.id });
      return Boolean(follow);
    });
    if (!on) continue;
    followed.push(id);
    await notify({ profileId: id, kind: "follow", actorProfileId: member.id, dedupeKey: `follow:${member.id}`, now }, executor);
  }
  return followed;
}

/**
 * One round of team upvotes on the live posts of the last
 * TEAM_POST_UPVOTE.windowDays days, the team's own posts included (the
 * other team profiles upvote them; a profile never upvotes its own).
 * Returns the posts upvoted. No notification, reputation or streak.
 */
export async function teamPostUpvoteRound(now: Date = new Date(), executor: Executor = db, { firstOnly = false }: TeamGestureOptions = {}): Promise<string[]> {
  const team = await teamProfiles(executor);
  if (team.length === 0) return [];
  const teamIds = team.map((member) => member.id);
  const days = firstOnly ? TEAM_POST_UPVOTE.newDays : TEAM_POST_UPVOTE.windowDays;
  const candidates = await executor
    .select({ id: clubPosts.id, not: clubPosts.profileId, createdAt: clubPosts.createdAt })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(
      and(
        isNull(clubPosts.removedAt),
        isNull(clubPosts.deletedAt),
        eq(clubProfiles.visibility, "visible"),
        listedProfileSql,
        gte(clubPosts.createdAt, new Date(now.getTime() - days * DAY_MS)),
        lte(clubPosts.createdAt, new Date(now.getTime() - FIRST_UPVOTE_MIN_AGE_MS)),
      ),
    )
    .orderBy(desc(clubPosts.createdAt), desc(clubPosts.id));
  if (candidates.length === 0) return [];
  const ids = candidates.map((row) => row.id);

  const given = new Given();
  for (const row of await executor.select().from(clubTeamGestures).where(and(inArray(clubTeamGestures.teamProfileId, teamIds), inArray(clubTeamGestures.postId, ids)))) {
    given.add(row.postId, row.teamProfileId, row.createdAt);
  }
  const byHand = await executor
    .select({ target: clubPostUpvotes.postId, by: clubPostUpvotes.voterProfileId })
    .from(clubPostUpvotes)
    .where(and(inArray(clubPostUpvotes.voterProfileId, teamIds), inArray(clubPostUpvotes.postId, ids)));
  const before = await executor
    .select({ target: clubNotifications.postId, by: clubNotifications.actorProfileId })
    .from(clubNotifications)
    .where(and(eq(clubNotifications.kind, "post_upvote"), inArray(clubNotifications.actorProfileId, teamIds), inArray(clubNotifications.postId, ids)));
  for (const row of [...byHand, ...before]) given.add(row.target, row.by);

  const due = candidates.flatMap((row) => {
    const member = given.next(row, team, now, firstOnly);
    return member ? [{ ...row, member }] : [];
  });
  const upvoted: string[] = [];
  for (const { id, not: authorId, member } of takeTurns(due, now, TEAM_POST_UPVOTE)) {
    const on = await executor.transaction(async (tx) => {
      const [first] = await tx.insert(clubTeamGestures).values({ teamProfileId: member.id, postId: id, createdAt: now }).onConflictDoNothing().returning({ id: clubTeamGestures.id });
      if (!first) return false;
      const [inside] = await tx
        .select({ same: sameAccountSql(sql`${member.id}::uuid`, sql`"club_profiles"."id"`) })
        .from(clubProfiles)
        .where(eq(clubProfiles.id, authorId));
      const [vote] = await tx
        .insert(clubPostUpvotes)
        .values({ postId: id, userId: member.ownerUserId, voterProfileId: member.id, sameAccount: inside?.same === true, automatic: true, createdAt: now })
        .onConflictDoNothing()
        .returning({ id: clubPostUpvotes.id });
      return Boolean(vote);
    });
    if (on) upvoted.push(id);
  }
  return upvoted;
}
