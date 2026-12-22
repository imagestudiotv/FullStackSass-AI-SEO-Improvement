import { inngest } from "@/inngest/client";
import { isAiConfigured } from "@/lib/ai/client";
import { SpentError } from "@/lib/blog/autopilot/model";
import { TEAM_COMMENTS_EVENT } from "@/lib/club/team-comment-rules";
import { planTeamComments, postTeamComment, writeTeamComments } from "@/lib/club/team-comments";

/**
 * Automatic comments from RepGet's team profiles on a new Network post
 * (Daniel, 22 Dec 2026; lib/club/team-comments.ts):
 *
 *   plan (three different team profiles, at random 15-28 min, 1.5-4 h and
 *   4.4-7 h after publishing) -> write the comments (one AI call)
 *   -> sleep until each time -> post that comment (the post read again first).
 *
 * Queued only while Admin -> Growth Club's "network_team_comments" switch is
 * on; every step asks again. The event id and the idempotency key are per
 * post, and every row of club_team_comments is posted at most once, so a
 * retry or a replay never comments twice. The random times are drawn once,
 * in the plan step, and stored; a replay reads them back.
 */
export const clubTeamComments = inngest.createFunction(
  {
    id: "club-team-comments",
    retries: 3,
    idempotency: "event.data.postId",
    triggers: [{ event: TEAM_COMMENTS_EVENT }],
  },
  async ({ event, step, logger, attempt, maxAttempts }) => {
    const postId = String(event.data.postId ?? "");
    const plan = await step.run("plan", () => planTeamComments(postId));
    if ("skipped" in plan) {
      logger.info({ postId, skipped: plan.skipped }, "Network team comments: nothing to do");
      return { skipped: plan.skipped };
    }

    // Written once; on the last try the job goes on without the ones that failed (they are then skipped).
    const lastTry = attempt + 1 >= (maxAttempts ?? 4);
    const written = await step.run("write", async () => {
      if (!isAiConfigured()) return { written: 0, costUsd: 0, note: "no ANTHROPIC_API_KEY" };
      try {
        return { ...(await writeTeamComments(postId)), note: "" };
      } catch (error) {
        if (!lastTry) throw error;
        return { written: 0, costUsd: error instanceof SpentError ? error.usage.costUsd : 0, note: (error instanceof Error ? error.message : "no answer").slice(0, 200) };
      }
    });
    logger.info({ postId, written: written.written, costUsd: written.costUsd, note: written.note || undefined }, "Network team comments: written");

    const outcomes: string[] = [];
    for (const row of plan.rows) {
      if (row.commentId || row.skipped) continue;
      await step.sleepUntil(`wait-${row.slot}`, new Date(row.dueAt));
      const outcome = await step.run(`comment-${row.slot}`, () => postTeamComment(postId, row.slot));
      outcomes.push(outcome);
      // The post gone or the switch off: nothing more.
      if (outcome === "gone" || outcome === "off") break;
    }
    logger.info({ postId, outcomes }, "Network team comments: done");
    return { outcomes, costUsd: written.costUsd };
  },
);
