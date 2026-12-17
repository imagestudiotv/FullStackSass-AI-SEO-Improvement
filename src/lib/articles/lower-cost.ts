import "server-only";

import { db } from "@/lib/db";
import type { Executor } from "@/lib/db/types";
import { readSwitch, switchKeys, switchOn } from "./website-switch";

/**
 * "Lower-cost articles" (client, 2026-12-18): Off, chosen websites, or all
 * websites, set on Admin > Spending (lib/articles/website-switch.ts). What it
 * changes is lib/articles/lower-cost-rules.ts. Read once per article, in the
 * generation job's first step, and kept with that run (brief.lowerCost).
 */
export const LOWER_COST_KEYS = switchKeys("lower_cost");

export const readLowerCostSettings = (executor: Pick<Executor, "select"> = db) => readSwitch(LOWER_COST_KEYS, executor);

/** Off when it cannot be read: the article is then written the usual way. */
export async function lowerCostOn(websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  try {
    return await switchOn(LOWER_COST_KEYS, websiteId, executor);
  } catch (error) {
    console.error("[lower-cost] the setting could not be read; the article is written the usual way", error instanceof Error ? error.message : error);
    return false;
  }
}
