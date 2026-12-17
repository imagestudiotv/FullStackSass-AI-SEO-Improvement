import { and, eq, inArray } from "drizzle-orm";

import { inngest } from "@/inngest/client";
import { db } from "@/lib/db";
import { videoIdeas, websites } from "@/lib/db/schema";
import { dailyVideoIdeasEnabled } from "@/lib/video/daily-ideas";
import { moveMadeClipsOffPendingIdeas, suggestVideoIdeas, writeExtraBatch } from "@/lib/video/ideas";

/** Split from videos.ts (2026-11-12) so each part has one owner; docs/videos.md. */

/**
 * Writes nothing while Admin -> Social posting -> "Daily video ideas" is off
 * (the default since 2026-12-17, lib/video/daily-ideas.ts): a customer who
 * opens the page or asks for ideas still gets them through the job below.
 */
export const videoIdeasDaily = inngest.createFunction(
  { id: "video-ideas-daily", retries: 1, triggers: [{ cron: "0 6 * * *" }] },
  async ({ step, logger }) => {
    if (!(await step.run("read-switch", () => dailyVideoIdeasEnabled()))) {
      logger.info({ step: "read-switch" }, "Daily video ideas are off");
      return { queued: 0, off: true };
    }
    // Websites that used videos in the last two weeks: the others get theirs when the page is opened.
    const targets = await step.run("select-websites", async () =>
      db
        .selectDistinct({ websiteId: videoIdeas.websiteId })
        .from(videoIdeas)
        .innerJoin(websites, eq(videoIdeas.websiteId, websites.id))
        .where(and(eq(websites.status, "ready"), inArray(videoIdeas.status, ["approved", "making", "ready", "scheduled", "posting", "posted", "skipped", "deleted"]))),
    );
    if (targets.length > 0) {
      await step.sendEvent(
        "queue-ideas",
        targets.map((target) => ({ name: "video/ideas.requested", data: { websiteId: target.websiteId } })),
      );
    }
    logger.info({ step: "queue-ideas", websiteCount: targets.length }, "Video ideas queued");
    return { queued: targets.length };
  },
);

/**
 * One website's ideas: the day's batch topped up to its twenty, or - with a
 * batchId - one of the day's free extra batches, reserved by
 * requestVideoIdeas (lib/video/batches.ts). One at a time per website.
 *
 * A failed try is retried once; each try counts an attempt on the batch row
 * (never reset), and the last one fails the batch (lib/video/ideas.ts).
 */
const RETRIES = 1;

export const suggestVideoIdeasJob = inngest.createFunction(
  {
    id: "suggest-video-ideas",
    retries: RETRIES,
    concurrency: { key: "event.data.websiteId", limit: 1 },
    triggers: [{ event: "video/ideas.requested" }],
  },
  async ({ event, step, logger, attempt }) => {
    const websiteId = String(event.data.websiteId);
    const batchId = typeof event.data.batchId === "string" ? event.data.batchId : null;
    const options = { retry: attempt > 0, final: attempt >= RETRIES };
    const result = await step.run("suggest", () =>
      batchId ? writeExtraBatch(batchId, new Date(), {}, options) : suggestVideoIdeas(websiteId, new Date(), {}, options),
    );
    logger.info({ step: "suggest", websiteId, batchId, created: result.created, reason: result.reason }, "Video ideas written");
    // Ideas still on the list from before (returned ones, an older batch) never keep a clip the website already made a video with.
    const moved = await step.run("move-made-clips", () => moveMadeClipsOffPendingIdeas(websiteId));
    if (moved > 0) logger.info({ step: "move-made-clips", websiteId, moved }, "Clips moved off made ones");
    return result;
  },
);
