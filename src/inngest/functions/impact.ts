import { inngest } from "@/inngest/client";
import { isMissingImpactSchema } from "@/lib/impact/schema-missing";
import { snapshotBatch, type SnapshotBatch } from "@/lib/impact/snapshots";

/**
 * RepGet Impact's daily totals (docs/impact.md, "Snapshots"): late in the
 * UTC day, one row per project for that day. The day is fixed in the first
 * step, so a retry after midnight still writes the day it belongs to, and
 * writing a day twice leaves one row. Runs whether the pages are switched on
 * or not: a chart can only show the days that were measured.
 */
const BATCHES_MAX = 200;

export const impactSnapshotsDaily = inngest.createFunction(
  { id: "impact-snapshots-daily", retries: 3, concurrency: { limit: 1 }, triggers: [{ cron: "10 23 * * *" }] },
  async ({ step, logger }) => {
    const day = await step.run("day", () => new Date().toISOString().slice(0, 10));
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
    logger.info({ day, written, failed: failed.length }, "Impact daily totals");
    return { day, written, failed };
  },
);
