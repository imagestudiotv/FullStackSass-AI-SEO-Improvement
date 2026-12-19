import "server-only";

import { eq } from "drizzle-orm";

import { notify } from "@/lib/club/notifications";
import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { takeEndingGrants } from "@/lib/plans/grants";

/**
 * "Your free Grow ends in two days": one notification on the website's
 * Network profile (the bell), once per period. The dashboard's own notice
 * (components/points/grow-period-notice.tsx) reads the period itself and
 * needs no job.
 */
export async function remindEndingGrants(now: Date = new Date(), executor: Executor = db): Promise<number> {
  let told = 0;
  for (const grant of await takeEndingGrants(executor, now)) {
    const [profile] = await executor.select({ id: clubProfiles.id }).from(clubProfiles).where(eq(clubProfiles.websiteId, grant.websiteId)).limit(1);
    if (!profile) continue;
    if (await notify({ profileId: profile.id, kind: "grow_ending", data: { day: grant.endsAt.toISOString().slice(0, 10) }, dedupeKey: `grow_ending:${grant.id}`, now }, executor)) told += 1;
  }
  return told;
}
