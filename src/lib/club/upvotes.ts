import "server-only";

import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { blogProfiles, clubFollows, clubProfiles, clubProfileUpvotes } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { FIRST_UPVOTE_MIN_AGE_MS, TEAM_UPVOTERS } from "./config";
import { notify } from "./notifications";
import { canActAs, sameAccount } from "./ownership";
import { rememberTeamGesture } from "./team-gesture-log";
import { voterFor, votesOf, type Voter } from "./voting";

/**
 * Profile upvotes and follows (docs/network.md). Anyone signed in upvotes a
 * profile once (toggled) as the profile they act as, never that profile
 * itself; a vote inside one account is shown but has no weight (same_account). RepGet's team profiles upvote
 * each new profile once, one per UTC day (teamUpvoteRound): the first when
 * the profile is an hour old (the hourly job), the next ones from the daily
 * job - days 1-3 with three team profiles. RepGet's own (team) profiles
 * never receive these automatic upvotes (Daniel, 2026-12-08: the team's
 * profiles were upvoting each other).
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

/** The votes a voter gave: their own, and for a RepGet team profile its automatic upvote (one per profile). */
function given(voter: Voter) {
  const own = and(isNull(clubProfileUpvotes.teamProfileId), votesOf(voter, { userId: clubProfileUpvotes.voterUserId, voterProfileId: clubProfileUpvotes.voterProfileId }));
  if (!voter.profileId) return own;
  return or(own, sql`${clubProfileUpvotes.teamProfileId} = (select me.blog_profile_id from ${clubProfiles} me where me.id = ${voter.profileId})`);
}

/** Turns the acting profile's upvote on a visible profile on or off (`as`: one of the member's, else the request's). */
export async function toggleProfileUpvote(userId: string, profileId: string, executor: Executor = db, as?: string | null): Promise<ToggleResult> {
  const [profile] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, profileId), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!profile) return { ok: false, error: "not_found" };
  const voter = await voterFor(userId, as, executor);
  if (voter.profileId === profileId) return { ok: false, error: "own" };
  const removed = await executor
    .delete(clubProfileUpvotes)
    .where(and(eq(clubProfileUpvotes.profileId, profileId), given(voter)))
    .returning({ id: clubProfileUpvotes.id });
  let on = false;
  if (removed.length === 0) {
    const inside = await sameAccount(voter, profileId, executor);
    await executor.insert(clubProfileUpvotes).values({ profileId, voterUserId: userId, voterProfileId: voter.profileId, sameAccount: inside }).onConflictDoNothing();
    on = true;
  }
  return { ok: true, on, count: await profileUpvotes(profileId, executor) };
}

/** Which of these profiles the member has upvoted as the profile they act as. */
export async function upvotedProfiles(userId: string, profileIds: string[], executor: Executor = db, as?: string | null): Promise<Set<string>> {
  if (profileIds.length === 0) return new Set();
  const rows = await executor
    .select({ profileId: clubProfileUpvotes.profileId })
    .from(clubProfileUpvotes)
    .where(and(given(await voterFor(userId, as, executor)), inArray(clubProfileUpvotes.profileId, profileIds)));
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

export type TeamRoundOptions = {
  /** Only profiles created in the last N days. */
  windowDays?: number;
  /** Only profiles at least this old (FIRST_UPVOTE_MIN_AGE_MS). */
  minAgeMs?: number;
  /** Only profiles with no team upvote yet (the hourly first-upvote job). */
  firstOnly?: boolean;
};

/**
 * One round of team upvotes: every visible member profile (never a team
 * profile) created in the last `windowDays` days, at least `minAgeMs` old,
 * that had no team upvote today gets the next team profile's upvote. Run
 * once a day, that is one per day until each team profile has given one;
 * with `firstOnly` (hourly) only profiles that have none yet. Returns the
 * profiles upvoted.
 */
export async function teamUpvoteRound(now: Date = new Date(), executor: Executor = db, options: TeamRoundOptions = {}): Promise<string[]> {
  const { windowDays = 7, minAgeMs = FIRST_UPVOTE_MIN_AGE_MS, firstOnly = false } = options;
  const team = await teamUpvoters(executor);
  if (team.length === 0) return [];
  const since = new Date(now.getTime() - windowDays * DAY_MS);
  const oldEnough = new Date(now.getTime() - minAgeMs);
  const today = new Date(`${utcDay(now)}T00:00:00Z`);
  const candidates = await executor
    .select({ id: clubProfiles.id, blogProfileId: clubProfiles.blogProfileId })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.visibility, "visible"), isNull(clubProfiles.blogProfileId), gte(clubProfiles.createdAt, since), lte(clubProfiles.createdAt, oldEnough)));
  if (candidates.length === 0) return [];
  const candidateIds = candidates.map((row) => row.id);
  const rounds = await executor
    .select({ profileId: clubProfileUpvotes.profileId, teamProfileId: clubProfileUpvotes.teamProfileId, createdAt: clubProfileUpvotes.createdAt })
    .from(clubProfileUpvotes)
    .where(and(isNotNull(clubProfileUpvotes.teamProfileId), inArray(clubProfileUpvotes.profileId, candidateIds)));
  // One per profile: a team profile whose owner upvoted as it already has given its upvote.
  const byHand = await executor
    .select({ profileId: clubProfileUpvotes.profileId, teamProfileId: clubProfiles.blogProfileId })
    .from(clubProfileUpvotes)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileUpvotes.voterProfileId))
    .where(and(isNotNull(clubProfiles.blogProfileId), inArray(clubProfileUpvotes.profileId, candidateIds)));
  const upvoted: string[] = [];
  for (const candidate of candidates) {
    const mine = rounds.filter((row) => row.profileId === candidate.id);
    const manual = byHand.filter((row) => row.profileId === candidate.id);
    if (firstOnly && mine.length > 0) continue;
    if (mine.some((row) => row.createdAt.getTime() >= today.getTime())) continue;
    const next = team.find((member) => member.id !== candidate.blogProfileId && ![...mine, ...manual].some((row) => row.teamProfileId === member.id));
    if (!next) continue;
    const inside = await sameAccount({ userId: next.ownerUserId }, candidate.id, executor);
    const inserted = await executor
      .insert(clubProfileUpvotes)
      .values({ profileId: candidate.id, voterUserId: next.ownerUserId, teamProfileId: next.id, sameAccount: inside, createdAt: now })
      .onConflictDoNothing()
      .returning({ id: clubProfileUpvotes.id });
    if (inserted.length > 0) upvoted.push(candidate.id);
  }
  return upvoted;
}

/** Profiles that received upvotes from other accounts since `since`, with how many (for the day's upvote emails). */
export async function upvotesReceivedSince(since: Date, executor: Executor = db): Promise<{ profileId: string; count: number; total: number }[]> {
  const rows = await executor
    .select({
      profileId: clubProfileUpvotes.profileId,
      count: sql<number>`count(*)::int`,
      total: sql<number>`(select count(*)::int from ${clubProfileUpvotes} t where t.profile_id = "club_profile_upvotes"."profile_id")`,
    })
    .from(clubProfileUpvotes)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileUpvotes.profileId))
    .where(and(gte(clubProfileUpvotes.createdAt, since), eq(clubProfileUpvotes.sameAccount, false), eq(clubProfiles.visibility, "visible"), isNotNull(clubProfiles.organizationId)))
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
  // A team profile's unfollow stays: the automatic round (team-gestures.ts) does not follow again.
  if (removed.length > 0) await rememberTeamGesture(actorProfileId, { profileId: targetProfileId }, executor);
  if (removed.length === 0) {
    await executor.insert(clubFollows).values({ followerProfileId: actorProfileId, followedProfileId: targetProfileId }).onConflictDoNothing();
    on = true;
    // "A new follower" (design notification seed); once per follower, however often they toggle; never from one's own account.
    if (!(await sameAccount({ userId, profileId: actorProfileId }, targetProfileId, executor))) await notify({ profileId: targetProfileId, kind: "follow", actorProfileId, dedupeKey: `follow:${actorProfileId}` }, executor);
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
