import "server-only";

import { eq } from "drizzle-orm";
import { cache } from "react";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { POINTS_CONTROL_KEY } from "./config";

/** The switch of Admin -> Free Grow: a missing row, or one that cannot be read, is OFF. */
export async function readPointsSwitch(executor: Pick<Executor, "select"> = db): Promise<boolean> {
  try {
    const [row] = await executor.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, POINTS_CONTROL_KEY)).limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[points] the switch could not be read", error);
    return false;
  }
}

/** readPointsSwitch once per request, for the pages. */
export const pointsEnabled = cache(async (): Promise<boolean> => readPointsSwitch());
