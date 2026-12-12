import "server-only";

import { eq } from "drizzle-orm";

import { db, isDatabaseConfigured } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";

/**
 * The administrators' "Interactive audit" switch (Admin -> Free tools), a
 * platform_controls row. A missing row is OFF, and OFF is today's /audit
 * exactly: the live scan, the category report and its share links are only
 * offered while it is on.
 */
export const INTERACTIVE_AUDIT_CONTROL_KEY = "interactive_audit";

/** Whether the interactive audit is on. Off when it cannot be read: the classic audit is the safe answer. */
export async function interactiveAuditEnabled(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  try {
    const [row] = await db
      .select({ enabled: platformControls.enabled })
      .from(platformControls)
      .where(eq(platformControls.key, INTERACTIVE_AUDIT_CONTROL_KEY))
      .limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[audit] the interactive audit switch could not be read", error);
    return false;
  }
}
