import "server-only";

import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";

import { isAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { IMPACT_CONTROL_KEY } from "./config";

/**
 * The switch of Admin -> Impact (docs/impact.md): OFF, the Impact pages are
 * a 404 for everybody but administrators, who can look at them first. A
 * missing row, or one that cannot be read, is OFF.
 */
export async function impactEnabled(executor: Executor = db): Promise<boolean> {
  try {
    const [row] = await executor.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, IMPACT_CONTROL_KEY)).limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[impact] the switch could not be read", error);
    return false;
  }
}

/** Whether this request may see the Impact pages. `preview`: only because it is an administrator's. */
export const impactAccess = cache(async (): Promise<{ open: boolean; preview: boolean }> => {
  if (await impactEnabled()) return { open: true, preview: false };
  const admin = await isAdmin();
  return { open: admin, preview: admin };
});

/** Ends the request with a 404 when the pages are closed to it. */
export async function requireImpact(): Promise<{ preview: boolean }> {
  const { open, preview } = await impactAccess();
  if (!open) notFound();
  return { preview };
}
