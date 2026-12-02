import { inngest } from "@/inngest/client";
import { isAiConfigured } from "@/lib/ai/client";
import { SpentError } from "@/lib/blog/autopilot/model";
import {
  addTeamComment,
  loadTeamEngagement,
  pauseMinutes,
  TEAM_ENGAGEMENT_EVENT,
  teamComments,
  teamUpvoteComment,
  teamUpvotePost,
  writeTeamComments,
} from "@/lib/blog/team-engagement";

/**
 * RepGet's blog profiles engage with a newly published blog post (Daniel,
 * 2026-12-02, ticket point 10; lib/blog/team-engagement.ts), each acting as
 * its owner account with its profile id:
 *
 *   load the plan -> write the comments (one Claude call)
 *   -> each profile upvotes the post      (a 1-4 minute pause before each)
 *   -> each profile posts its comment     (a 2-6 minute pause before each)
 *   -> each comment gets the others' upvotes (a 1-3 minute pause before each comment's)
 *
 * About 15 to 40 minutes in all, the pauses fixed per post (replay-safe).
 * Every action is its own step and idempotent: a retry never upvotes or
 * comments twice, and an article (all its languages) is engaged with once -
 * the event id is per post, the idempotency key per post, and every action
 * checks what the profile has already done. A post unpublished meanwhile is
 * left alone from then on; so is everything once the switch is off, and a
 * profile switched off meanwhile does nothing more.
 */
export const blogTeamEngagement = inngest.createFunction(
  {
    id: "blog-team-engagement",
    retries: 3,
    concurrency: { limit: 1 },
    idempotency: "event.data.postId",
    triggers: [{ event: TEAM_ENGAGEMENT_EVENT }],
  },
  async ({ event, step, logger, attempt, maxAttempts }) => {
    const postId = String(event.data.postId ?? "");
    const plan = await step.run("load", () => loadTeamEngagement(postId));
    if (!plan) {
      logger.info({ postId }, "Blog team engagement: switched off, no active profile, or the post is not published - nothing to do");
      return { skipped: true };
    }

    /*
      The comments, written once. A failure is retried like any step; on the
      last try the job goes on without them (the upvotes still happen).
    */
    const lastTry = attempt + 1 >= (maxAttempts ?? 4);
    const written = await step.run("write-comments", async () => {
      if (!isAiConfigured()) return { comments: [], costUsd: 0, note: "no ANTHROPIC_API_KEY" };
      try {
        return { ...(await writeTeamComments(plan)), note: "" };
      } catch (error) {
        if (!lastTry) throw error;
        const costUsd = error instanceof SpentError ? error.usage.costUsd : 0;
        return { comments: [], costUsd, note: (error instanceof Error ? error.message : "no answer").slice(0, 200) };
      }
    });
    logger.info(
      { postId, comments: written.comments.length, costUsd: written.costUsd, note: written.note || undefined },
      "Blog team engagement: comments written",
    );

    let live = true;
    for (const [index, profile] of plan.profiles.entries()) {
      if (!live) break;
      await step.sleep(`pause-upvote-${index + 1}`, `${pauseMinutes(postId, `upvote-${index}`, 1, 4)}m`);
      const outcome = await step.run(`upvote-${index + 1}`, () => teamUpvotePost(profile.profileId, postId));
      // The post unpublished, or the switch turned off: nothing more. A profile switched off is only skipped.
      live = outcome === "done" || outcome === "inactive";
    }

    for (const [index, comment] of written.comments.entries()) {
      if (!live) break;
      await step.sleep(`pause-comment-${index + 1}`, `${pauseMinutes(postId, `comment-${index}`, 2, 6)}m`);
      await step.run(`comment-${index + 1}`, () => addTeamComment(comment.profileId, postId, comment.body));
    }

    // Every profile's shown comment (also one posted by an earlier run) gets the other profiles' upvotes.
    const profileIds = plan.profiles.map((profile) => profile.profileId);
    const comments = live ? await step.run("team-comments", () => teamComments(plan.discussionId, profileIds)) : [];
    for (const [index, comment] of comments.entries()) {
      await step.sleep(`pause-comment-upvotes-${index + 1}`, `${pauseMinutes(postId, `comment-upvotes-${index}`, 1, 3)}m`);
      await step.run(`comment-upvotes-${index + 1}`, async () => {
        let given = 0;
        for (const voter of profileIds) {
          if (voter === comment.profileId) continue;
          const outcome = await teamUpvoteComment(voter, comment.id);
          if (outcome === "done") given += 1;
          if (outcome === "off" || outcome === "gone") break;
        }
        return given;
      });
    }

    logger.info({ postId, profiles: plan.profiles.length, comments: comments.length, live }, "Blog team engagement: done");
    return { profiles: plan.profiles.length, comments: comments.length, costUsd: written.costUsd };
  },
);
