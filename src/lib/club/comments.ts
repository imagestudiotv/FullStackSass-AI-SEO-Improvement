import "server-only";

import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubCommentUpvotes, clubComments, clubPosts, clubProfiles, clubReports } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { COMMENT_MAX, COMMENTS_PER_DAY, COMMENTS_SHOWN } from "./engage-config";
import { dayOf } from "./engage-rules";
import { onCommentUpvoteToggled } from "./engage-hooks";
import { cleanMentions, notifyMentions } from "./mentions";
import { notify } from "./notifications";
import { canActAs, sameAccount } from "./ownership";
import { voterFor, votesOf } from "./voting";

/**
 * Comments on posts (design commentsHTML / commentBranch): written as one of
 * the member's profiles, replies nested to any depth (a reply keeps the
 * comment it answers as its parent), upvoted as "helpful" by other
 * profiles (+10 reputation to the author, at most 3 rewarded a day; never
 * one's own, and nothing inside one account), reported once per member and removed by an administrator, or
 * deleted by their author.
 */

const liveComment = and(isNull(clubComments.removedAt), isNull(clubComments.deletedAt));
const livePost = and(isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt));
const upvoteCount = sql<number>`(select count(*)::int from ${clubCommentUpvotes} u where u.comment_id = "club_comments"."id")`;

export type CommentView = {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  createdAt: Date;
  upvotes: number;
  upvoted: boolean;
  /** Written as the profile the viewer acts as. */
  own: boolean;
  /** Written as any of the viewer's profiles: they may delete it. */
  manage?: boolean;
  author: { id: string; handle: string; businessName: string; logoUrl: string | null };
};

/**
 * Live comments of these posts, oldest first, with the viewer's marks:
 * `profileIds` is who they act as (their upvotes, their own comments),
 * `manageIds` every profile of their account; at most `perPost`
 * (COMMENTS_SHOWN) per post.
 */
export async function listComments(
  postIds: string[],
  viewer: { userId: string | null; profileIds: string[]; manageIds?: string[] } = { userId: null, profileIds: [] },
  executor: Executor = db,
  perPost: number = COMMENTS_SHOWN,
): Promise<Map<string, CommentView[]>> {
  const ids = [...new Set(postIds)];
  const out = new Map<string, CommentView[]>();
  if (ids.length === 0) return out;
  const rows = await executor
    .select({
      id: clubComments.id,
      postId: clubComments.postId,
      parentId: clubComments.parentId,
      body: clubComments.body,
      createdAt: clubComments.createdAt,
      upvotes: upvoteCount,
      authorId: clubProfiles.id,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
      logoUrl: clubProfiles.logoUrl,
    })
    .from(clubComments)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubComments.profileId))
    .where(and(inArray(clubComments.postId, ids), liveComment, eq(clubProfiles.visibility, "visible")))
    .orderBy(asc(clubComments.createdAt), asc(clubComments.id))
    .limit(ids.length * perPost);
  const mine = viewer.userId && rows.length
    ? new Set(
        (
          await executor
            .select({ commentId: clubCommentUpvotes.commentId })
            .from(clubCommentUpvotes)
            .where(and(votesOf(await voterFor(viewer.userId, viewer.profileIds[0], executor), clubCommentUpvotes), inArray(clubCommentUpvotes.commentId, rows.map((row) => row.id))))
        ).map((row) => row.commentId),
      )
    : new Set<string>();
  const own = new Set(viewer.profileIds);
  const manage = new Set([...viewer.profileIds, ...(viewer.manageIds ?? [])]);
  for (const row of rows) {
    const list = out.get(row.postId) ?? [];
    if (list.length >= perPost) continue;
    list.push({
      id: row.id,
      postId: row.postId,
      parentId: row.parentId,
      body: row.body,
      createdAt: row.createdAt,
      upvotes: Number(row.upvotes),
      upvoted: mine.has(row.id),
      own: own.has(row.authorId),
      manage: manage.has(row.authorId),
      author: { id: row.authorId, handle: row.handle, businessName: row.businessName, logoUrl: row.logoUrl },
    });
    out.set(row.postId, list);
  }
  return out;
}

export type CommentError = "no_profile" | "hidden" | "not_found" | "empty" | "too_long" | "rate";

/** Writes a comment (or a reply) on a live post as `profileId`; notifies the post's and the parent's authors. */
export async function addComment(
  /** `team`: an automatic comment of a team profile (22 Dec 2026, team-comments.ts): not counted against the daily limit. */
  input: { userId: string; profileId: string; postId: string; parentId?: string | null; body: string; now?: Date; team?: boolean },
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: CommentError }> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const [me] = await executor.select({ visibility: clubProfiles.visibility }).from(clubProfiles).where(eq(clubProfiles.id, input.profileId)).limit(1);
  if (!me) return { ok: false, error: "no_profile" };
  if (me.visibility !== "visible") return { ok: false, error: "hidden" };
  const [post] = await executor.select({ id: clubPosts.id, profileId: clubPosts.profileId }).from(clubPosts).where(and(eq(clubPosts.id, input.postId), livePost)).limit(1);
  if (!post) return { ok: false, error: "not_found" };
  const body = (await cleanMentions(String(input.body ?? "").replace(/\r\n/g, "\n"), executor)).trim();
  if (!body) return { ok: false, error: "empty" };
  if (body.length > COMMENT_MAX) return { ok: false, error: "too_long" };
  let parent: { id: string; profileId: string } | null = null;
  if (input.parentId) {
    const [row] = await executor
      .select({ id: clubComments.id, profileId: clubComments.profileId, parentId: clubComments.parentId })
      .from(clubComments)
      .where(and(eq(clubComments.id, input.parentId), eq(clubComments.postId, post.id), liveComment))
      .limit(1);
    if (!row) return { ok: false, error: "not_found" };
    // Replies nest (design commentBranch): a reply to a reply stays under the comment it answers.
    parent = { id: row.id, profileId: row.profileId };
  }
  const now = input.now ?? new Date();
  const [today] = await executor
    .select({ n: sql<number>`count(*)::int` })
    .from(clubComments)
    .where(and(eq(clubComments.profileId, input.profileId), gte(clubComments.createdAt, new Date(`${dayOf(now)}T00:00:00Z`))));
  if (!input.team && Number(today?.n ?? 0) >= COMMENTS_PER_DAY) return { ok: false, error: "rate" };
  const [row] = await executor
    .insert(clubComments)
    .values({ postId: post.id, profileId: input.profileId, userId: input.userId, parentId: parent?.id ?? null, body, createdAt: now })
    .returning({ id: clubComments.id });
  // Between profiles of one account nobody is told (18 Dec 2026).
  const who = { userId: input.userId, profileId: input.profileId };
  if (!(await sameAccount(who, post.profileId, executor))) await notify({ profileId: post.profileId, kind: "comment", actorProfileId: input.profileId, postId: post.id, dedupeKey: `comment:${row.id}`, now }, executor);
  if (parent && parent.profileId !== post.profileId && !(await sameAccount(who, parent.profileId, executor))) {
    await notify({ profileId: parent.profileId, kind: "reply", actorProfileId: input.profileId, postId: post.id, dedupeKey: `reply:${row.id}`, now }, executor);
  }
  await notifyMentions({ text: body, userId: input.userId, authorProfileId: input.profileId, postId: post.id, commentId: row.id, now }, executor);
  return { ok: true, id: row.id };
}

/** The author (anyone who may act as its profile) deletes their comment. */
export async function deleteComment(userId: string, commentId: string, executor: Executor = db): Promise<boolean> {
  const [comment] = await executor.select({ profileId: clubComments.profileId }).from(clubComments).where(eq(clubComments.id, commentId)).limit(1);
  if (!comment || !(await canActAs(userId, comment.profileId, executor))) return false;
  await executor.update(clubComments).set({ deletedAt: new Date() }).where(and(eq(clubComments.id, commentId), isNull(clubComments.deletedAt)));
  return true;
}

/** Reports a live comment, once per member; it stays live and is listed for the administrators. */
export async function reportComment(userId: string, commentId: string, executor: Executor = db): Promise<"reported" | "already" | "not_found"> {
  const [comment] = await executor.select({ id: clubComments.id }).from(clubComments).where(and(eq(clubComments.id, commentId), liveComment)).limit(1);
  if (!comment) return "not_found";
  const inserted = await executor
    .insert(clubReports)
    .values({ targetType: "comment", targetId: commentId, reporterUserId: userId })
    .onConflictDoNothing()
    .returning({ id: clubReports.id });
  if (inserted.length === 0) return "already";
  await executor
    .update(clubComments)
    .set({ reportCount: sql`${clubComments.reportCount} + 1`, reportedAt: sql`coalesce(${clubComments.reportedAt}, now())` })
    .where(eq(clubComments.id, commentId));
  return "reported";
}

/** Turns the acting profile's "helpful" upvote on a comment on or off; never on its own (`as`: one of the member's profiles, else the request's). */
export async function toggleCommentUpvote(
  userId: string,
  commentId: string,
  executor: Executor = db,
  now: Date = new Date(),
  as?: string | null,
): Promise<{ ok: true; on: boolean; count: number } | { ok: false; error: "not_found" | "own" }> {
  const [comment] = await executor
    .select({ id: clubComments.id, profileId: clubComments.profileId })
    .from(clubComments)
    .where(and(eq(clubComments.id, commentId), liveComment))
    .limit(1);
  if (!comment) return { ok: false, error: "not_found" };
  const voter = await voterFor(userId, as, executor);
  if (voter.profileId === comment.profileId) return { ok: false, error: "own" };
  const removed = await executor
    .delete(clubCommentUpvotes)
    .where(and(eq(clubCommentUpvotes.commentId, commentId), votesOf(voter, clubCommentUpvotes)))
    .returning({ userId: clubCommentUpvotes.userId });
  const on = removed.length === 0;
  if (on) {
    const inside = await sameAccount(voter, comment.profileId, executor);
    await executor.insert(clubCommentUpvotes).values({ commentId, userId, voterProfileId: voter.profileId, sameAccount: inside, createdAt: now }).onConflictDoNothing();
  }
  try {
    await onCommentUpvoteToggled({ voterUserId: userId, commentId, authorProfileId: comment.profileId, on, voterProfileId: voter.profileId, withdrawn: removed.map((vote) => vote.userId), now }, executor);
  } catch (error) {
    console.error("[club] helpful endorsement reward not recorded", error);
  }
  const [row] = await executor.select({ n: sql<number>`count(*)::int` }).from(clubCommentUpvotes).where(eq(clubCommentUpvotes.commentId, commentId));
  return { ok: true, on, count: Number(row?.n ?? 0) };
}

/** Reported comments for the administrators (removed ones included, to restore). */
export async function listReportedComments(limit = 100, executor: Executor = db) {
  return executor
    .select({
      id: clubComments.id,
      postId: clubComments.postId,
      body: clubComments.body,
      reportCount: clubComments.reportCount,
      reportedAt: clubComments.reportedAt,
      removedAt: clubComments.removedAt,
      handle: clubProfiles.handle,
      businessName: clubProfiles.businessName,
    })
    .from(clubComments)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubComments.profileId))
    .where(and(isNotNull(clubComments.reportedAt), isNull(clubComments.deletedAt)))
    .orderBy(desc(clubComments.reportedAt))
    .limit(limit);
}

/** An administrator removes (or restores) a comment. */
export async function setCommentRemoved(commentId: string, removed: boolean, adminEmail: string, executor: Executor = db): Promise<boolean> {
  const rows = await executor
    .update(clubComments)
    .set(removed ? { removedAt: new Date(), removedBy: adminEmail } : { removedAt: null, removedBy: null })
    .where(eq(clubComments.id, commentId))
    .returning({ id: clubComments.id });
  return rows.length > 0;
}
