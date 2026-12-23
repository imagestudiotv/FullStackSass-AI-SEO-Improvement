import { inngest } from "@/inngest/client";
import { connectedConfigured, refreshConnectedBatch } from "@/lib/impact/connected";
import { isMissingImpactSchema } from "@/lib/impact/schema-missing";
import { snapshotBatch, type SnapshotBatch } from "@/lib/impact/snapshots";
import { mailSuggestions } from "@/lib/impact/suggest";
import { refreshVideoBatch, youtubeConfigured } from "@/lib/impact/youtube";

/**
 * RepGet Impact's daily totals (docs/impact.md, "Snapshots"): late in the
 * UTC day, one row per project for that day. The day is fixed in the first
 * step, so a retry after midnight still writes the day it belongs to, and
 * writing a day twice leaves one row. Runs whether the pages are switched on
 * or not: a chart can only show the days that were measured.
 *
 * Before that it reads the linked YouTube videos' own numbers, when there is
 * a key (lib/impact/youtube.ts), and the posts' numbers through the
 * workspace's connected accounts (lib/impact/connected.ts). Whatever
 * happens there, the totals are written: with the numbers that are known.
 *
 * Last, the owners of projects that readers suggested links to hear about
 * them, at most once a day per project (lib/impact/suggest.ts).
 */
const BATCHES_MAX = 200;
/** 500 videos each: at most 100 of the 10,000 units a key has per day. */
const VIDEO_BATCHES_MAX = 10;
/** 20 workspaces each. */
const CONNECTED_BATCHES_MAX = 25;
/** 50 projects each. */
const SUGGESTION_BATCHES_MAX = 10;

export const impactSnapshotsDaily = inngest.createFunction(
  { id: "impact-snapshots-daily", retries: 3, concurrency: { limit: 1 }, triggers: [{ cron: "10 23 * * *" }] },
  async ({ step, logger }) => {
    const day = await step.run("day", () => new Date().toISOString().slice(0, 10));
    if (youtubeConfigured()) {
      for (let batch = 0; batch < VIDEO_BATCHES_MAX; batch += 1) {
        const videos = await step.run(`videos-${batch}`, async () => {
          try {
            return await refreshVideoBatch();
          } catch (error) {
            console.error("[impact] the YouTube numbers were not read", error);
            return { state: "refused", checked: 0, updated: 0, missing: 0, more: false };
          }
        });
        if (!videos.more) break;
      }
    }
    if (connectedConfigured()) {
      for (let batch = 0; batch < CONNECTED_BATCHES_MAX; batch += 1) {
        const posts = await step.run(`connected-${batch}`, async () => {
          try {
            return await refreshConnectedBatch();
          } catch (error) {
            console.error("[impact] the connected accounts' numbers were not read", error);
            return { workspaces: 0, updated: 0, more: false };
          }
        });
        if (!posts.more) break;
      }
    }
    let after: string | null = null;
    let written = 0;
    const failed: string[] = [];
    for (let batch = 0; batch < BATCHES_MAX; batch += 1) {
      const result: SnapshotBatch = await step.run(`projects-${batch}`, async () => {
        try {
          return await snapshotBatch({ day, after });
        } catch (error) {
          if (!isMissingImpactSchema(error)) throw error;
          console.warn("[impact] the Impact tables do not exist yet (migration 0130)");
          return { written: 0, failed: [], next: null };
        }
      });
      written += result.written;
      failed.push(...result.failed);
      after = result.next;
      if (!after) break;
    }
    let mailed = 0;
    for (let batch = 0; batch < SUGGESTION_BATCHES_MAX; batch += 1) {
      const result = await step.run(`suggestions-${batch}`, async () => {
        try {
          return await mailSuggestions();
        } catch (error) {
          // Before migration 0144 the columns are missing; the totals are written either way.
          console.error("[impact] the suggestions emails were not sent", error);
          return { mailed: 0, more: false };
        }
      });
      mailed += result.mailed;
      if (!result.more) break;
    }
    logger.info({ day, written, failed: failed.length, mailed }, "Impact daily totals");
    return { day, written, failed, mailed };
  },
);
