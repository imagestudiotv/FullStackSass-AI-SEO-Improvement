import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Admin -> Monthly banners: "Monthly banner and email" (docs/monthly-banner.md). A platform_controls row like the
 * other switches; a missing row is OFF, so deploying this makes and sends nothing until an administrator turns it on.
 * The email also needs Admin -> Emails on (lib/email/lifecycle.ts): while that is off, banners are made but no email
 * goes.
 */
export const MONTHLY_BANNER_CONTROL_KEY = "monthly_banner";

export async function monthlyBannerEnabled(executor: Executor = db): Promise<boolean> {
  const [row] = await executor.select({ enabled: platformControls.enabled }).from(platformControls).where(eq(platformControls.key, MONTHLY_BANNER_CONTROL_KEY)).limit(1);
  return row?.enabled ?? false;
}
