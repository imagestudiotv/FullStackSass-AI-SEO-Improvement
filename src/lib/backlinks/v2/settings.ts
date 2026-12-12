import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings, platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * The administrators' switch "Backlink matching v2" and its monthly cap per
 * host (Admin -> Partner Network -> Operations).
 *
 * The switch is a platform_controls row, OFF when missing - so the day this
 * ships nothing changes: the review page lists partner websites
 * alphabetically, as before, customers see their links as before and the v2
 * jobs do nothing. On, the review page ranks candidates with their score
 * breakdown and a one-click "Place link", customers see each link's status
 * with dates, and the weekly profile and monthly re-check jobs run.
 *
 * It is deliberately NOT one of lib/publishing/controls.ts CONTROL_KEYS:
 * those are publishing switches with locks; this one only changes what the
 * admin and report screens read.
 *
 * The cap is a credit_settings number (the per-setting number pattern of
 * lib/publishing/daily-cap.ts): v2 lets a host give at most this many partner
 * links per calendar month. A missing row is DEFAULT_HOST_MONTHLY_CAP.
 */

export const MATCHING_V2_CONTROL_KEY = "backlink_matching_v2";
export const HOST_MONTHLY_CAP_KEY = "backlink_v2_host_monthly_cap";
export const DEFAULT_HOST_MONTHLY_CAP = 4;
export const MAX_HOST_MONTHLY_CAP = 100;

/** Whether v2 is on. A missing row, or one that cannot be read, is OFF (today's behaviour). */
export async function matchingV2Enabled(executor: Pick<Executor, "select"> = db): Promise<boolean> {
  try {
    const [row] = await executor
      .select({ enabled: platformControls.enabled })
      .from(platformControls)
      .where(eq(platformControls.key, MATCHING_V2_CONTROL_KEY))
      .limit(1);
    return row?.enabled ?? false;
  } catch (error) {
    console.error("[backlinks v2] the switch could not be read - treated as off", error);
    return false;
  }
}

/** The monthly cap per host (1..MAX_HOST_MONTHLY_CAP). */
export async function hostMonthlyCap(executor: Pick<Executor, "select"> = db): Promise<number> {
  const [row] = await executor
    .select({ value: creditSettings.value })
    .from(creditSettings)
    .where(eq(creditSettings.key, HOST_MONTHLY_CAP_KEY))
    .limit(1);
  return row ? Math.min(MAX_HOST_MONTHLY_CAP, Math.max(1, row.value)) : DEFAULT_HOST_MONTHLY_CAP;
}

export type MatchingV2Settings = {
  enabled: boolean;
  cap: number;
  updatedBy: string | null;
  updatedAt: Date | null;
  reason: string | null;
};

export async function readMatchingV2Settings(executor: Pick<Executor, "select"> = db): Promise<MatchingV2Settings> {
  const [row] = await executor
    .select({ enabled: platformControls.enabled, updatedBy: platformControls.updatedBy, updatedAt: platformControls.updatedAt, reason: platformControls.reason })
    .from(platformControls)
    .where(eq(platformControls.key, MATCHING_V2_CONTROL_KEY))
    .limit(1);
  return {
    enabled: row?.enabled ?? false,
    cap: await hostMonthlyCap(executor),
    updatedBy: row?.updatedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
    reason: row?.reason ?? null,
  };
}

/** Writes the switch and the cap. The caller authorizes and audits. */
export async function writeMatchingV2Settings(
  input: { enabled: boolean; cap: number; reason: string; actor: string },
  executor: Executor = db,
): Promise<void> {
  const now = new Date();
  const cap = Math.min(MAX_HOST_MONTHLY_CAP, Math.max(1, Math.trunc(input.cap)));
  await executor
    .insert(platformControls)
    .values({ key: MATCHING_V2_CONTROL_KEY, enabled: input.enabled, reason: input.reason, updatedBy: input.actor, updatedAt: now })
    .onConflictDoUpdate({
      target: platformControls.key,
      set: { enabled: input.enabled, reason: input.reason, updatedBy: input.actor, updatedAt: now },
    });
  await executor
    .insert(creditSettings)
    .values({ key: HOST_MONTHLY_CAP_KEY, value: cap, updatedBy: input.actor, updatedAt: now })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value: cap, updatedBy: input.actor, updatedAt: now } });
}
