import "server-only";

import { and, desc, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfileFeedback, clubProfileFeedbackVotes, clubProfiles, clubReports } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { dayOf } from "./engage-rules";
import { FEEDBACK_MAX, FEEDBACK_PER_DAY, FEEDBACK_SHOWN, type FeedbackRow } from "./feedback-rules";
import { notify } from "./notifications";
import { canActAs, sameAccount, sameAccountSql } from "./ownership";
import { rpTotals } from "./reputation";
import { voterFor, votesOf } from "./voting";

/**
 * Feedback on a profile (the design's Feedback tab, feedbackPanel /
 * feedbackBranch): written as one of the member's profiles on another
 * profile (a profile may only reply on its own), nested replies, one upvote
 * per profile (never on one's own), deleted by its author, reported once per
 * member and removed by an administrator (Admin -> Growth Club).
 */

const live = and(isNull(clubProfileFeedback.deletedAt), isNull(clubProfileFeedback.removedAt));
const votes = sql<number>`(select count(*)::int from ${clubProfileFeedbackVotes} v where v.feedback_id = "club_profile_feedback"."id")`;

/** The profile's feedback (removed ones too, the threads keep them while they have replies), with the viewer's marks. */
export async function listFeedback(
  profileId: string,
  viewer: { userId: string | null; profileIds: string[]; manageIds?: string[] } = { userId: null, profileIds: [] },
  executor: Executor = db,
): Promise<FeedbackRow[]> {
  const rows = await executor
    .select({
      id: clubProfileFeedback.id,
      parentId: clubProfileFeedback.parentId,
      body: clubProfileFeedback.body,
      createdAt: clubProfileFeedback.createdAt,
      deletedAt: clubProfileFeedback.deletedAt,
      removedAt: clubProfileFeedback.removedAt,
      upvotes: votes,
      authorId: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
      visibility: clubProfiles.visibility,
    })
    .from(clubProfileFeedback)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileFeedback.authorProfileId))
    .where(eq(clubProfileFeedback.profileId, profileId))
    .orderBy(desc(clubProfileFeedback.createdAt))
    .limit(FEEDBACK_SHOWN);
  const ids = rows.map((row) => row.id);
  const mine =
    viewer.userId && ids.length
      ? new Set(
          (
            await executor
              .select({ id: clubProfileFeedbackVotes.feedbackId })
              .from(clubProfileFeedbackVotes)
              .where(and(votesOf(await voterFor(viewer.userId, viewer.profileIds[0], executor), clubProfileFeedbackVotes), inArray(clubProfileFeedbackVotes.feedbackId, ids)))
          ).map((row) => row.id),
        )
      : new Set<string>();
  const rp = await rpTotals(rows.map((row) => row.authorId), executor);
  const own = new Set(viewer.profileIds);
  const manage = new Set([...viewer.profileIds, ...(viewer.manageIds ?? [])]);
  return rows.map((row) => ({
    id: row.id,
    parentId: row.parentId,
    body: row.body,
    createdAt: row.createdAt,
    // A hidden author's words go with their profile, like their posts.
    gone: row.deletedAt !== null || row.removedAt !== null || row.visibility !== "visible",
    upvotes: Number(row.upvotes),
    upvoted: mine.has(row.id),
    own: own.has(row.authorId),
    manage: manage.has(row.authorId),
    author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl, rp: rp.get(row.authorId) ?? 0 },
  }));
}

/** Live feedback items per profile (the header's "n Comments" and the Feedback tab's count). */
export async function feedbackCounts(profileIds: string[], executor: Executor = db): Promise<Map<string, number>> {
  const ids = [...new Set(profileIds)];
  if (ids.length === 0) return new Map();
  const rows = await executor
    .select({ profileId: clubProfileFeedback.profileId, n: sql<number>`count(*)::int` })
    .from(clubProfileFeedback)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileFeedback.authorProfileId))
    .where(and(inArray(clubProfileFeedback.profileId, ids), live, eq(clubProfiles.visibility, "visible")))
    .groupBy(clubProfileFeedback.profileId);
  return new Map(rows.map((row) => [row.profileId, Number(row.n)]));
}

/**
 * Feedback this profile RECEIVED (growth: the Trusted Feedback achievement,
 * "Receive 3 feedback on your profile"): live items on its profile - neither
 * deleted by their author nor removed by an administrator - first-level
 * feedback and replies alike, written by another visible profile outside
 * its own account. So the owner's replies on its own profile, and items
 * written as another profile of the same account, never count.
 */
export async function countFeedbackReceived(profileId: string, executor: Executor = db): Promise<number> {
  const [row] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubProfileFeedback)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileFeedback.authorProfileId))
    .where(
      and(
        eq(clubProfileFeedback.profileId, profileId),
        ne(clubProfileFeedback.authorProfileId, profileId),
        eq(clubProfiles.visibility, "visible"),
        sql`not ${sameAccountSql(sql`${clubProfileFeedback.authorProfileId}`, sql`${profileId}::uuid`)}`,
        live,
      ),
    );
  return Number(row?.n ?? 0);
}

export type FeedbackError = "no_profile" | "hidden" | "not_found" | "own" | "parent" | "empty" | "too_long" | "rate";

/**
 * Writes feedback (or a reply) on `profileId` as `authorProfileId`. A
 * profile may only reply on its own page (the design: "Leave
 * feedback on another member's profile, or reply to feedback on your own").
 */
export async function addFeedback(
  input: { userId: string; authorProfileId: string; profileId: string; parentId?: string | null; body: string; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: FeedbackError }> {
  if (!(await canActAs(input.userId, input.authorProfileId, executor))) return { ok: false, error: "no_profile" };
  const [author] = await executor.select({ visibility: clubProfiles.visibility }).from(clubProfiles).where(eq(clubProfiles.id, input.authorProfileId)).limit(1);
  if (!author) return { ok: false, error: "no_profile" };
  if (author.visibility !== "visible") return { ok: false, error: "hidden" };
  const [target] = await executor.select({ visibility: clubProfiles.visibility }).from(clubProfiles).where(eq(clubProfiles.id, input.profileId)).limit(1);
  if (!target || target.visibility !== "visible") return { ok: false, error: "not_found" };
  if (!input.parentId && input.authorProfileId === input.profileId) return { ok: false, error: "own" };
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > FEEDBACK_MAX) return { ok: false, error: "too_long" };
  if (input.parentId) {
    const [parent] = await executor
      .select({ id: clubProfileFeedback.id })
      .from(clubProfileFeedback)
      .where(and(eq(clubProfileFeedback.id, input.parentId), eq(clubProfileFeedback.profileId, input.profileId), live))
      .limit(1);
    if (!parent) return { ok: false, error: "parent" };
  }
  const now = input.now ?? new Date();
  const [today] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubProfileFeedback)
    .where(and(eq(clubProfileFeedback.authorProfileId, input.authorProfileId), gte(clubProfileFeedback.createdAt, new Date(`${dayOf(now)}T00:00:00Z`))));
  if (Number(today?.n ?? 0) >= FEEDBACK_PER_DAY) return { ok: false, error: "rate" };
  const [row] = await executor
    .insert(clubProfileFeedback)
    .values({ profileId: input.profileId, authorProfileId: input.authorProfileId, userId: input.userId, parentId: input.parentId ?? null, body, createdAt: now })
    .returning({ id: clubProfileFeedback.id });
  // The profile hears of feedback from someone else (never of a profile of its own account).
  if (!(await sameAccount({ userId: input.userId, profileId: input.authorProfileId }, input.profileId, executor))) await notify({ profileId: input.profileId, kind: "feedback", actorProfileId: input.authorProfileId, dedupeKey: `feedback:${row.id}`, now }, executor);
  return { ok: true, id: row.id };
}

/** The author (anyone who may act as the writing profile) deletes their feedback; its votes go with it. */
export async function deleteFeedback(userId: string, feedbackId: string, executor: Executor = db): Promise<boolean> {
  const [item] = await executor
    .select({ authorProfileId: clubProfileFeedback.authorProfileId })
    .from(clubProfileFeedback)
    .where(and(eq(clubProfileFeedback.id, feedbackId), isNull(clubProfileFeedback.deletedAt)))
    .limit(1);
  if (!item || !(await canActAs(userId, item.authorProfileId, executor))) return false;
  await executor.update(clubProfileFeedback).set({ deletedAt: new Date() }).where(eq(clubProfileFeedback.id, feedbackId));
  await executor.delete(clubProfileFeedbackVotes).where(eq(clubProfileFeedbackVotes.feedbackId, feedbackId));
  return true;
}

/** Turns the acting profile's upvote on a feedback item on or off; never on its own (`as`: one of the member's profiles, else the request's). */
export async function toggleFeedbackVote(
  userId: string,
  feedbackId: string,
  executor: Executor = db,
  as?: string | null,
): Promise<{ ok: true; on: boolean; count: number } | { ok: false; error: "not_found" | "own" }> {
  const [item] = await executor
    .select({ authorProfileId: clubProfileFeedback.authorProfileId })
    .from(clubProfileFeedback)
    .where(and(eq(clubProfileFeedback.id, feedbackId), live))
    .limit(1);
  if (!item) return { ok: false, error: "not_found" };
  const voter = await voterFor(userId, as, executor);
  if (voter.profileId === item.authorProfileId) return { ok: false, error: "own" };
  const removed = await executor
    .delete(clubProfileFeedbackVotes)
    .where(and(eq(clubProfileFeedbackVotes.feedbackId, feedbackId), votesOf(voter, clubProfileFeedbackVotes)))
    .returning({ id: clubProfileFeedbackVotes.id });
  const on = removed.length === 0;
  if (on) await executor.insert(clubProfileFeedbackVotes).values({ feedbackId, userId, voterProfileId: voter.profileId }).onConflictDoNothing();
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubProfileFeedbackVotes).where(eq(clubProfileFeedbackVotes.feedbackId, feedbackId));
  return { ok: true, on, count: Number(row?.n ?? 0) };
}

/** Reports a live feedback item, once per member; it stays live and is listed for the administrators. */
export async function reportFeedback(userId: string, feedbackId: string, executor: Executor = db): Promise<"reported" | "already" | "not_found"> {
  const [item] = await executor.select({ id: clubProfileFeedback.id }).from(clubProfileFeedback).where(and(eq(clubProfileFeedback.id, feedbackId), live)).limit(1);
  if (!item) return "not_found";
  const inserted = await executor
    .insert(clubReports)
    .values({ targetType: "feedback", targetId: feedbackId, reporterUserId: userId })
    .onConflictDoNothing()
    .returning({ id: clubReports.id });
  if (inserted.length === 0) return "already";
  await executor
    .update(clubProfileFeedback)
    .set({ reportCount: sql`${clubProfileFeedback.reportCount} + 1`, reportedAt: sql`coalesce(${clubProfileFeedback.reportedAt}, now())` })
    .where(eq(clubProfileFeedback.id, feedbackId));
  return "reported";
}

/** Reported feedback for the administrators (removed ones included, to restore). */
export async function listReportedFeedback(limit = 100, executor: Executor = db) {
  const about = sql<string>`(select p.handle from ${clubProfiles} p where p.id = "club_profile_feedback"."profile_id")`;
  return executor
    .select({
      id: clubProfileFeedback.id,
      body: clubProfileFeedback.body,
      reportCount: clubProfileFeedback.reportCount,
      reportedAt: clubProfileFeedback.reportedAt,
      removedAt: clubProfileFeedback.removedAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      aboutHandle: about,
    })
    .from(clubProfileFeedback)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileFeedback.authorProfileId))
    .where(and(isNotNull(clubProfileFeedback.reportedAt), isNull(clubProfileFeedback.deletedAt)))
    .orderBy(desc(clubProfileFeedback.reportedAt))
    .limit(limit);
}

/** An administrator removes (or restores) a feedback item. */
export async function setFeedbackRemoved(feedbackId: string, removed: boolean, adminEmail: string, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .update(clubProfileFeedback)
    .set(removed ? { removedAt: new Date(), removedBy: adminEmail } : { removedAt: null, removedBy: null })
    .where(eq(clubProfileFeedback.id, feedbackId))
    .returning({ id: clubProfileFeedback.id });
  return rows.length > 0;
}

/** The feedback item's profile (for revalidating its page). */
export async function feedbackProfileHandle(feedbackId: string, executor: Executor = db): Promise<string | null> {
  const [row] = await executor
    .select({ handle: clubProfiles.handle })
    .from(clubProfileFeedback)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubProfileFeedback.profileId))
    .where(eq(clubProfileFeedback.id, feedbackId))
    .limit(1);
  return row?.handle ?? null;
}
