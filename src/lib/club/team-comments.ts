import "server-only";

import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { MODELS } from "@/lib/ai/client";
import { askClaude } from "@/lib/blog/autopilot/model";
import { db } from "@/lib/db";
import { blogProfiles, clubPostImages, clubPosts, clubProfiles, clubTeamComments, platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { trackPlatform } from "@/lib/spending/record";
import { queueJob } from "@/inngest/send";

import { addComment } from "./comments";
import { TEAM_UPVOTERS } from "./config";
import { sameAccount } from "./ownership";
import {
  checkedTeamComment,
  pickTeamProfiles,
  TEAM_COMMENTS_CONTROL_KEY,
  TEAM_COMMENTS_EVENT,
  teamCommentCount,
  teamCommentDelays,
  teamCommentInstructions,
  teamCommentMaterial,
  teamCommentSkip,
} from "./team-comment-rules";

/**
 * Automatic comments from RepGet's team profiles on a new Network post
 * (Daniel, 22 Dec 2026; docs/network.md "Automatic comments from the team
 * profiles"). The job (inngest/functions/club-team-comments.ts):
 *
 *   plan (how many: 1, 2 or 3 at random; who and when: that many different
 *   team profiles, at random 15-28 min, 1.5-4 h and 4.4-7 h after
 *   publishing, the first windows) -> write them (one AI call) -> at each
 *   time, post one comment.
 *
 * - OFF unless Admin -> Growth Club's switch (platform_controls
 *   "network_team_comments") is on: nothing is queued, and every step asks
 *   again, so switching it off stops a run under way at its next step.
 * - Never on a post of a team profile, or of a business of the same account
 *   as a team profile (no profile comments on its own account's post); never
 *   on a poll or a post with almost nothing to read (team-comment-rules.ts).
 * - Before each comment the post is read again: removed, deleted or its
 *   business hidden, nothing more is posted.
 * - Idempotent: club_team_comments holds one row per comment (unique per
 *   post and slot, and per post and team profile); a replayed or retried
 *   step finds its row and posts nothing twice; the comments are written
 *   once (a row with its text is never written again).
 * - The AI call (MODELS.GENERATION, low effort) is recorded in Admin ->
 *   Spending as "network_team_comments". The comments go through addComment
 *   like any member's (mentions, notifications) but not its daily limit.
 */

export type TeamCommentPlanRow = { slot: number; teamProfileId: string; dueAt: string; body: string | null; commentId: string | null; skipped: string | null };

export type TeamCommentSkip = "off" | "gone" | "team" | "poll" | "nothing_to_read" | "no_team";

/** Whether the administrators turned the automatic comments on. A missing row, or one that cannot be read, is OFF. */
export async function teamCommentsEnabled(executor: Executor = db): Promise<boolean> {
  try {
    const [row] = await executor.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, TEAM_COMMENTS_CONTROL_KEY)).limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[club] the team comments switch could not be read", error);
    return false;
  }
}

/** Queues the job for a post just published. Nothing while the switch is off. Never throws: the post already exists. */
export async function scheduleTeamComments(postId: string, executor: Executor = db): Promise<boolean> {
  try {
    if (!(await teamCommentsEnabled(executor))) return false;
    return await queueJob({ id: `club-team-comments-${postId}`, name: TEAM_COMMENTS_EVENT, data: { postId } });
  } catch (error) {
    console.error("[club] the team comments could not be queued", error);
    return false;
  }
}

type TeamMember = { profileId: string; ownerUserId: string; name: string; role: string };

/** The team's visible Network profiles (the active blog profiles, at most TEAM_UPVOTERS), in their order. */
async function teamMembers(executor: Executor): Promise<TeamMember[]> {
  return executor
    .select({ profileId: clubProfiles.id, ownerUserId: blogProfiles.ownerUserId, name: clubProfiles.businessName, role: blogProfiles.role })
    .from(blogProfiles)
    .innerJoin(clubProfiles, eq(clubProfiles.blogProfileId, blogProfiles.id))
    .where(and(eq(blogProfiles.active, true), eq(clubProfiles.visibility, "visible")))
    .orderBy(asc(blogProfiles.sortOrder), asc(blogProfiles.name), asc(blogProfiles.id))
    .limit(TEAM_UPVOTERS);
}

type LivePost = { id: string; profileId: string; kind: string; title: string | null; body: string; createdAt: Date; teamAuthor: boolean; alts: (string | null)[] };

/** The post while it is live and its business visible; null otherwise. */
async function livePost(postId: string, executor: Executor): Promise<LivePost | null> {
  const [post] = await executor
    .select({ id: clubPosts.id, profileId: clubPosts.profileId, kind: clubPosts.kind, title: clubPosts.title, body: clubPosts.body, createdAt: clubPosts.createdAt, blogProfileId: clubProfiles.blogProfileId })
    .from(clubPosts)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubPosts.profileId))
    .where(and(eq(clubPosts.id, postId), isNull(clubPosts.removedAt), isNull(clubPosts.deletedAt), eq(clubProfiles.visibility, "visible")))
    .limit(1);
  if (!post) return null;
  const pictures = await executor.select({ alt: clubPostImages.alt }).from(clubPostImages).where(eq(clubPostImages.postId, postId)).orderBy(asc(clubPostImages.position));
  return { id: post.id, profileId: post.profileId, kind: post.kind, title: post.title, body: post.body, createdAt: post.createdAt, teamAuthor: Boolean(post.blogProfileId), alts: pictures.map((picture) => picture.alt) };
}

async function planRows(postId: string, executor: Executor): Promise<TeamCommentPlanRow[]> {
  const rows = await executor
    .select({ slot: clubTeamComments.slot, teamProfileId: clubTeamComments.teamProfileId, dueAt: clubTeamComments.dueAt, body: clubTeamComments.body, commentId: clubTeamComments.commentId, skipped: clubTeamComments.skipped })
    .from(clubTeamComments)
    .where(eq(clubTeamComments.postId, postId))
    .orderBy(asc(clubTeamComments.slot));
  return rows.map((row) => ({ ...row, dueAt: row.dueAt.toISOString() }));
}

/**
 * Who comments when: 1, 2 or 3 different team profiles (teamCommentCount),
 * one in each of the first windows, timed from when the post was published. A post planned before
 * keeps its plan (the rows are read back, never drawn again).
 */
export async function planTeamComments(
  postId: string,
  { random = Math.random, executor = db }: { random?: () => number; executor?: Executor } = {},
): Promise<{ rows: TeamCommentPlanRow[] } | { skipped: TeamCommentSkip }> {
  if (!(await teamCommentsEnabled(executor))) return { skipped: "off" };
  const planned = await planRows(postId, executor);
  if (planned.length > 0) return { rows: planned };
  const post = await livePost(postId, executor);
  if (!post) return { skipped: "gone" };
  if (post.teamAuthor) return { skipped: "team" };
  const skip = teamCommentSkip(post);
  if (skip) return { skipped: skip };
  const team: TeamMember[] = [];
  for (const member of await teamMembers(executor)) {
    if (!(await sameAccount({ userId: member.ownerUserId, profileId: member.profileId }, post.profileId, executor))) team.push(member);
  }
  if (team.length === 0) return { skipped: "no_team" };
  const chosen = pickTeamProfiles(team, teamCommentCount(random), random);
  const delays = teamCommentDelays(random);
  await executor
    .insert(clubTeamComments)
    .values(chosen.map((member, index) => ({ postId, slot: index + 1, teamProfileId: member.profileId, dueAt: new Date(post.createdAt.getTime() + delays[index] * 60_000) })))
    .onConflictDoNothing();
  return { rows: await planRows(postId, executor) };
}

/**
 * Writes the planned comments that have no text yet, in one AI call, and
 * records its cost. A row that already has its text is never written again,
 * so a replay pays nothing.
 */
export async function writeTeamComments(postId: string, executor: Executor = db): Promise<{ written: number; costUsd: number }> {
  const waiting = await executor
    .select({ slot: clubTeamComments.slot, teamProfileId: clubTeamComments.teamProfileId, name: clubProfiles.businessName, role: blogProfiles.role })
    .from(clubTeamComments)
    .innerJoin(clubProfiles, eq(clubProfiles.id, clubTeamComments.teamProfileId))
    .leftJoin(blogProfiles, eq(blogProfiles.id, clubProfiles.blogProfileId))
    .where(and(eq(clubTeamComments.postId, postId), isNull(clubTeamComments.body), isNull(clubTeamComments.commentId), isNull(clubTeamComments.skipped)))
    .orderBy(asc(clubTeamComments.slot));
  if (waiting.length === 0) return { written: 0, costUsd: 0 };
  const post = await livePost(postId, executor);
  const material = post ? teamCommentMaterial(post) : null;
  if (!material) return { written: 0, costUsd: 0 };
  const model = MODELS.GENERATION;
  const { value, usage } = await askClaude({
    system: teamCommentInstructions(),
    request: [
      `<post>\n${material.replace(/<\/?\s*post/gi, (match) => match.replace("<", "&lt;"))}\n</post>`,
      "",
      `Write ${waiting.length} comment${waiting.length === 1 ? "" : "s"}, one for each of these profiles, in this order (profile is the number):`,
      ...waiting.map((row, index) => `${index + 1}. ${row.name}${row.role === "partner" ? ", a partner business of RepGet" : ", RepGet's own team"}.`),
    ].join("\n"),
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        comments: {
          type: "array",
          items: { type: "object", additionalProperties: false, properties: { profile: { type: "integer" }, body: { type: "string" } }, required: ["profile", "body"] },
        },
      },
      required: ["comments"],
    },
    effort: "low",
    model,
    // Recorded below as the Network's, not as RepGet's blog.
    ownBlog: false,
  });
  await trackPlatform({
    kind: "llm",
    provider: "anthropic",
    model,
    purpose: "network_team_comments",
    costUsd: usage.costUsd,
    quantity: usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens,
    metadata: { postId },
  });
  let written = 0;
  const used = new Set<number>();
  for (const raw of Array.isArray(value.comments) ? value.comments : []) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const index = Math.trunc(Number(item.profile)) - 1;
    const row = waiting[index];
    const body = checkedTeamComment(item.body);
    if (!row || !body || used.has(index)) continue;
    used.add(index);
    const saved = await executor
      .update(clubTeamComments)
      .set({ body })
      .where(and(eq(clubTeamComments.postId, postId), eq(clubTeamComments.slot, row.slot), isNull(clubTeamComments.body)))
      .returning({ slot: clubTeamComments.slot });
    written += saved.length;
  }
  return { written, costUsd: usage.costUsd };
}

export type TeamCommentOutcome = "posted" | "already" | "off" | "gone" | "no_text" | "profile";

/**
 * Posts one planned comment, at its time. Asks again first: the switch on,
 * the post live and its business visible, the team profile still able to
 * comment. Once per row: a row with its comment (or a reason it was
 * skipped) is left alone.
 */
export async function postTeamComment(postId: string, slot: number, { now = new Date(), executor = db }: { now?: Date; executor?: Executor } = {}): Promise<TeamCommentOutcome> {
  const run = async (tx: Executor): Promise<TeamCommentOutcome> => {
    const [row] = await tx
      .select({ id: clubTeamComments.id, teamProfileId: clubTeamComments.teamProfileId, body: clubTeamComments.body, commentId: clubTeamComments.commentId, skipped: clubTeamComments.skipped })
      .from(clubTeamComments)
      .where(and(eq(clubTeamComments.postId, postId), eq(clubTeamComments.slot, slot)))
      .for("update")
      .limit(1);
    if (!row || row.commentId || row.skipped) return "already";
    const skip = async (reason: Exclude<TeamCommentOutcome, "posted" | "already">) => {
      await tx.update(clubTeamComments).set({ skipped: reason, doneAt: now }).where(eq(clubTeamComments.id, row.id));
      return reason;
    };
    if (!(await teamCommentsEnabled(tx))) return skip("off");
    if (!(await livePost(postId, tx))) return skip("gone");
    if (!row.body) return skip("no_text");
    const [owner] = await tx
      .select({ userId: blogProfiles.ownerUserId })
      .from(clubProfiles)
      .innerJoin(blogProfiles, eq(blogProfiles.id, clubProfiles.blogProfileId))
      .where(and(eq(clubProfiles.id, row.teamProfileId), eq(blogProfiles.active, true)))
      .limit(1);
    if (!owner) return skip("profile");
    const added = await addComment({ userId: owner.userId, profileId: row.teamProfileId, postId, body: row.body, now, team: true }, tx);
    if (!added.ok) return skip(added.error === "not_found" ? "gone" : "profile");
    await tx.update(clubTeamComments).set({ commentId: added.id, doneAt: now }).where(eq(clubTeamComments.id, row.id));
    return "posted";
  };
  return executor === db ? db.transaction((tx) => run(tx)) : run(executor);
}

/** The planned rows of several posts (Admin and tests). */
export async function teamCommentRows(postIds: string[], executor: Executor = db) {
  if (postIds.length === 0) return [];
  return executor.select().from(clubTeamComments).where(inArray(clubTeamComments.postId, postIds)).orderBy(asc(clubTeamComments.postId), asc(clubTeamComments.slot));
}
