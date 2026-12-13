import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * THE SWITCH: platform_controls "blog_writer_v2", "New blog writer" in
 * Admin -> Blog -> Autopilot (Daniel, 2026-12-12). A missing row is OFF, and
 * OFF is the autopilot exactly as before (lib/blog/autopilot/write.ts, the
 * house style). ON, every new autopilot article is planned and written by the
 * new writer (lib/blog/writer-v2/write.ts) and checked before it is saved
 * (lib/blog/writer-v2/quality-check.ts).
 *
 * Read when a run takes its topic (lib/blog/autopilot/run.ts
 * startAutopilotRun) and kept with the run, so a run started before the
 * switch moved finishes with the writer it started with.
 *
 * The rewrite tool (Admin -> Blog -> Rewrite posts) always uses the new
 * writer: it exists to rewrite with it, and nothing there runs by itself.
 */
export const BLOG_WRITER_V2_CONTROL_KEY = "blog_writer_v2";

export async function blogWriterV2Enabled(executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ enabled: platformControls.enabled })
    .from(platformControls)
    .where(eq(platformControls.key, BLOG_WRITER_V2_CONTROL_KEY))
    .limit(1);
  return row?.enabled ?? false;
}
