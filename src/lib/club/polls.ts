import "server-only";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubPolls, clubPollVotes, clubPosts, clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { POLL_MAX_OPTIONS, POLL_MIN_OPTIONS, POLL_OPTION_MAX, POLL_QUESTION_MAX } from "./engage-config";
import { cleanPollOptions } from "./engage-rules";
import { createPost, type PostError } from "./feed";
import { canActAs } from "./ownership";

/**
 * Poll posts (design pollCard / pollFields): the post's text is the
 * question, 2-6 options, one vote per profile (club_poll_votes unique on
 * post and profile, so two votes at once still make one) - the author's
 * own included (Daniel, 2026-12-08: "I need to be able vote my poll") -
 * results as bars once voted; the author also sees who voted for what
 * (design poll-author-details). A poll can be edited until someone votes
 * (lib/club/feed.ts updatePost), never after. A poll never closes (Daniel,
 * 22 Dec 2026): from 16 to 22 Dec 2026 polls had an end, migration 0136
 * cleared every one.
 */

export type PollVoter = { name: string; handle: string; option: number };

export type PollView = { options: string[]; counts: number[]; total: number; mine: number | null; author: boolean; voters?: PollVoter[] };

export type PollError = PostError | "options" | "question";

/** Publishes a poll as `profileId`: the post (live at once) and its options. */
export async function createPollPost(
  input: { userId: string; profileId: string; question: string; options: unknown; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; id: string } | { ok: false; error: PollError }> {
  const question = String(input.question ?? "").trim();
  if (!question) return { ok: false, error: "empty" };
  if (question.length > POLL_QUESTION_MAX) return { ok: false, error: "question" };
  const options = cleanPollOptions(input.options, { min: POLL_MIN_OPTIONS, max: POLL_MAX_OPTIONS, length: POLL_OPTION_MAX });
  if (!options) return { ok: false, error: "options" };
  return executor.transaction(async (tx) => {
    const post = await createPost({ userId: input.userId, profileId: input.profileId, body: question, kind: "poll", now: input.now }, tx);
    if (!post.ok) return post;
    await tx.insert(clubPolls).values({ postId: post.id, options });
    return post;
  });
}

/** The polls among these posts, with counts and the vote and the author's view of the profiles given (the one the viewer acts as). */
export async function pollsFor(postIds: string[], viewerProfileIds: string[] = [], executor: Executor = db): Promise<Map<string, PollView>> {
  const ids = [...new Set(postIds)];
  const out = new Map<string, PollView>();
  if (ids.length === 0) return out;
  const polls = await executor
    .select({ postId: clubPolls.postId, options: clubPolls.options, authorId: clubPosts.profileId })
    .from(clubPolls)
    .innerJoin(clubPosts, eq(clubPosts.id, clubPolls.postId))
    .where(inArray(clubPolls.postId, ids));
  if (polls.length === 0) return out;
  const counts = await executor
    .select({ postId: clubPollVotes.postId, option: clubPollVotes.optionIndex, n: sql<number>`count(*)::int` })
    .from(clubPollVotes)
    .where(inArray(clubPollVotes.postId, polls.map((poll) => poll.postId)))
    .groupBy(clubPollVotes.postId, clubPollVotes.optionIndex);
  const mine = viewerProfileIds.length
    ? await executor
        .select({ postId: clubPollVotes.postId, option: clubPollVotes.optionIndex })
        .from(clubPollVotes)
        .where(and(inArray(clubPollVotes.postId, polls.map((poll) => poll.postId)), inArray(clubPollVotes.profileId, viewerProfileIds)))
    : [];
  const own = new Set(viewerProfileIds);
  // The author's view: each voter and their choice ("Only you as the author can see individual votes").
  const authored = polls.filter((poll) => own.has(poll.authorId)).map((poll) => poll.postId);
  const voters = authored.length
    ? await executor
        .select({ postId: clubPollVotes.postId, option: clubPollVotes.optionIndex, name: clubProfiles.businessName, handle: clubProfiles.handle })
        .from(clubPollVotes)
        .innerJoin(clubProfiles, eq(clubProfiles.id, clubPollVotes.profileId))
        .where(inArray(clubPollVotes.postId, authored))
        .orderBy(clubPollVotes.createdAt)
    : [];
  for (const poll of polls) {
    const options = Array.isArray(poll.options) ? poll.options.map(String) : [];
    const tally = options.map((_, index) => Number(counts.find((row) => row.postId === poll.postId && row.option === index)?.n ?? 0));
    out.set(poll.postId, {
      options,
      counts: tally,
      total: tally.reduce((sum, n) => sum + n, 0),
      mine: mine.find((row) => row.postId === poll.postId)?.option ?? null,
      author: own.has(poll.authorId),
      ...(own.has(poll.authorId) ? { voters: voters.filter((row) => row.postId === poll.postId).map((row) => ({ name: row.name, handle: row.handle, option: row.option })) } : {}),
    });
  }
  return out;
}

export type VoteError = "no_profile" | "not_found" | "option" | "own" | "already";

/** Votes as `profileId` (one the member may act as): once per profile and poll, the author's own poll included, at any time while the post is live. */
export async function votePoll(
  input: { userId: string; profileId: string; postId: string; option: number; now?: Date },
  executor: Executor = db,
): Promise<{ ok: true; poll: PollView } | { ok: false; error: VoteError; poll?: PollView }> {
  if (!(await canActAs(input.userId, input.profileId, executor))) return { ok: false, error: "no_profile" };
  const [poll] = await executor
    .select({ options: clubPolls.options, authorId: clubPosts.profileId })
    .from(clubPolls)
    .innerJoin(clubPosts, eq(clubPosts.id, clubPolls.postId))
    .where(and(eq(clubPolls.postId, input.postId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt)))
    .limit(1);
  if (!poll) return { ok: false, error: "not_found" };
  const now = input.now ?? new Date();
  const option = Math.floor(Number(input.option));
  if (!Number.isInteger(option) || option < 0 || option >= (poll.options?.length ?? 0)) return { ok: false, error: "option" };
  const inserted = await executor
    .insert(clubPollVotes)
    .values({ postId: input.postId, profileId: input.profileId, userId: input.userId, optionIndex: option, createdAt: now })
    .onConflictDoNothing()
    .returning({ id: clubPollVotes.id });
  const view = (await pollsFor([input.postId], [input.profileId], executor)).get(input.postId)!;
  return inserted.length > 0 ? { ok: true, poll: view } : { ok: false, error: "already", poll: view };
}
