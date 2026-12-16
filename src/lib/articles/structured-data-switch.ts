import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Whether articles are sent with their structured data (structured-data.ts):
 * one platform_controls row, on its own, whatever "Safer articles" says. A
 * missing row is OFF, so nothing that is sent changes until somebody acts.
 *
 * Read once per delivery, by a destination that can use it. Never throws: an
 * article goes out without it rather than not at all.
 */
export const ARTICLE_SCHEMA_KEY = "article_schema:enabled";

export async function articleSchemaOn(executor: Pick<Executor, "select"> = db): Promise<boolean> {
  try {
    const [row] = await executor.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, ARTICLE_SCHEMA_KEY)).limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[structured-data] the switch could not be read: sent without it", error instanceof Error ? error.name : "unknown");
    return false;
  }
}
