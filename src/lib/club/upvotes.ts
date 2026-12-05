import "server-only";

import { and, asc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { blogProfiles, clubFollows, clubProfiles, clubProfileUpvotes } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { TEAM_UPVOTERS } from "./config";
import { notify } from "./notifications";
import { canActAs } from "./ownership";

/**
 * Profile upvotes and follows (docs/network.md). Anyone signed in upvotes a
 * profile once (toggled), never their own. RepGet's team profiles upvote
 * each new profile once, one per UTC day (teamUpvoteRound, the daily job):
 * days 1-3 with three team profiles.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** A UTC day ("2026-12-04"). */
export function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

export type ToggleResult = { ok: true; on: boolean; count: number } | { ok: false; error: "not_found" | "own" };

async function profileUpvotes(profileId: string, executor: Executor): Promise<number> {
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfileUpvotes).where(eq(clubProfileUpvotes.profileId, profileId));
  return Number(row?.n ?? 0);
}

/** Turns the member's own upvote on a visible profile on or off. */
export async function toggleProfileUpvote(userId: string, profileId: string, executor: Executor = db): Promise<ToggleResult> {
  const [profile] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, profileId), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!profile) return { ok: false, error: "not_found" };
  if (await canActAs(userId, profileId, executor)) return { ok: false, error: "own" };
  const mine = and(eq(clubProfileUpvotes.profileId, profileId), eq(clubProfileUpvotes.voterUserId, userId), isNull(clubProfileUpvotes.teamProfileId));
  const removed = await executor.delete(clubProfileUpvotes).where(mine).returning({ id: clubProfileUpvotes.id });
  let on = false;
  if (removed.length === 0) {
    await executor.insert(clubProfileUpvotes).values({ profileId, voterUserId: userId }).onConflictDoNothing();
    on = true;
  }
  return { ok: true, on, count: await profileUpvotes(profileId, executor) };
}

/** Which of these profiles the member has upvoted (their own upvotes only). */
export async function upvotedProfiles(userId: string, profileIds: string[], executor: Executor = db): Promise<Set<string>> {
  if (profileIds.length === 0) return new Set();
  const rows = await executor
    .select({ profileId: clubProfileUpvotes.profileId })
    .from(clubProfileUpvotes)
    .where(and(eq(clubProfileUpvotes.voterUserId, userId), isNull(clubProfileUpvotes.teamProfileId), inArray(clubProfileUpvotes.profileId, profileIds)));
  return new Set(rows.map((row) => row.profileId));
}

/** The team profiles that upvote new profiles: the active blog profiles in their order, at most TEAM_UPVOTERS. */
export async function teamUpvoters(executor: Executor = db): Promise<{ id: string; ownerUserId: string }[]> {
  return executor
    .select({ id: blogProfiles.id, ownerUserId: blogProfiles.ownerUserId })
    .from(blogProfiles)
    .where(eq(blogProfiles.active, true))
    .orderBy(asc(blogProfiles.sortOrder), asc(blogProfiles.name), asc(blogProfiles.id))
    .limit(TEAM_UPVOTERS);
}

/**
 * One round of team upvotes: every visible profile created in the last
 * `windowDays` days that had no team upvote today gets the next team
 * profile's upvote (a team profile never upvotes itself). Run once a day,
 * that is one per day until each team profile has given one. Returns the
 * profiles upvoted.
 */
export async function teamUpvoteRound(now: Date = new Date(), executor: Executor = db, windowDays = 7): Promise<string[]> {
  const team = await teamUpvoters(executor);
  if (team.length === 0) return [];
  const since = new Date(now.getTime() - windowDays * DAY_MS);
  const today = new Date(`${utcDay(now)}T00:00:00Z`);
  const candidates = await executor
    .select({ id: clubProfiles.id, blogProfileId: clubProfiles.blogProfileId })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.visibility, "visible"), gte(clubProfiles.createdAt, since)));
  if (candidates.length === 0) return [];
  const given = await executor
    .select({ profileId: clubProfileUpvotes.profileId, teamProfileId: clubProfileUpvotes.teamProfileId, createdAt: clubProfileUpvotes.createdAt })
    .from(clubProfileUpvotes)
    .where(and(isNotNull(clubProfileUpvotes.teamProfileId), inArray(clubProfileUpvotes.profileId, candidates.map((row) => row.id))));
  const upvoted: string[] = [];
  for (const candidate of candidates) {
    const mine = given.filter((row) => row.profileId === candidate.id);
    if (mine.some((row) => row.createdAt.getTime() >= today.getTime())) continue;
    const next = team.find((member) => member.id !== candidate.blogProfileId && !mine.some((row) => row.teamProfileId === member.id));
    if (!next) continue;
    const inserted = await executor
      .insert(clubProfileUpvotes)
      .values({ profileId: candidate.id, voterUserId: next.ownerUserId, teamProfileId: next.id, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: clubProfileUpvotes.id });
    if (inserted.length > 0) upvoted.push(candidate.id);
  }
  return upvoted;
}

/** Profiles that received upvotes since `since`, with how many (for the day's upvote emails). */
export async function upvotesReceivedSince(since: Date, executor: Executor = db): Promise<{ profileId: string; count: number; total: number }[]> {
  const rows = await executor
    .select({
      profileId: clubProfileUpvotes.profileId,
      count: sql<number>`count(*)::int`,
      total: sql<number>`(select count(*)::int from ${clubProfileUpvotes} t where t.profile_id = "club_profile_upvotes"."profile_id")`,
    })
    .from(clubProfileUpvotes)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileUpvotes.profileId))
    .where(and(gte(clubProfileUpvotes.createdAt, since), eq(clubProfiles.visibility, "visible"), isNotNull(clubProfiles.organizationId)))
    .groupBy(clubProfileUpvotes.profileId);
  return rows.map((row) => ({ profileId: row.profileId, count: Number(row.count), total: Number(row.total) }));
}

/* ------------------------------------------------------------------------- */
/* Follows                                                                    */
/* ------------------------------------------------------------------------- */

export type FollowResult = { ok: true; on: boolean; followers: number } | { ok: false; error: "not_found" | "own" | "no_profile" };

/** `actorProfileId` (one the member may act as) follows or unfollows a visible profile. */
export async function toggleFollow(userId: string, actorProfileId: string | null, targetProfileId: string, executor: Executor = db): Promise<FollowResult> {
  if (!actorProfileId || !(await canActAs(userId, actorProfileId, executor))) return { ok: false, error: "no_profile" };
  if (actorProfileId === targetProfileId) return { ok: false, error: "own" };
  const [target] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, targetProfileId), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!target) return { ok: false, error: "not_found" };
  const pair = and(eq(clubFollows.followerProfileId, actorProfileId), eq(clubFollows.followedProfileId, targetProfileId));
  const removed = await executor.delete(clubFollows).where(pair).returning({ id: clubFollows.id });
  let on = false;
  if (removed.length === 0) {
    await executor.insert(clubFollows).values({ followerProfileId: actorProfileId, followedProfileId: targetProfileId }).onConflictDoNothing();
    on = true;
    // "A new follower" (design notification seed); once per follower, however often they toggle.
    await notify({ profileId: targetProfileId, kind: "follow", actorProfileId, dedupeKey: `follow:${actorProfileId}` }, executor);
  }
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubFollows).where(eq(clubFollows.followedProfileId, targetProfileId));
  return { ok: true, on, followers: Number(row?.n ?? 0) };
}

/** Which of these profiles `actorProfileId` follows. */
export async function followedProfiles(actorProfileId: string, profileIds: string[], executor: Executor = db): Promise<Set<string>> {
  if (profileIds.length === 0) return new Set();
  const rows = await executor
    .select({ id: clubFollows.followedProfileId })
    .from(clubFollows)
    .where(and(eq(clubFollows.followerProfileId, actorProfileId), inArray(clubFollows.followedProfileId, profileIds)));
  return new Set(rows.map((row) => row.id));
}
