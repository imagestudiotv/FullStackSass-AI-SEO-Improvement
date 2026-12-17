import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Admin -> Social posting -> "Daily video ideas" (client, 2026-12-17: no
 * videos are to be generated for now). On, the morning job writes the day's
 * ideas of every website that uses videos; off - the default, and a missing
 * row - it writes nothing. What a customer asks for is never affected: opening
 * the Videos page, New ideas and making a video work either way.
 */
export const DAILY_VIDEO_IDEAS_CONTROL_KEY = "video_ideas_daily";

export async function dailyVideoIdeasEnabled(executor: Executor = db): Promise<boolean> {
  const [row] = await executor
    .select({ enabled: platformControls.enabled })
    .from(platformControls)
    .where(eq(platformControls.key, DAILY_VIDEO_IDEAS_CONTROL_KEY))
    .limit(1);
  return row?.enabled === true;
}
