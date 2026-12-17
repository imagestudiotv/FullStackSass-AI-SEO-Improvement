"use server";

import { revalidatePath } from "next/cache";

import { queueJob } from "@/inngest/send";
import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { serviceSpendLimits } from "@/lib/db/schema";
import { forgetSpendingCache } from "@/lib/spending/limits";
import { forgetLimitNotices } from "@/lib/spending/notices";
import { isServiceId, SERVICE_LABEL } from "@/lib/spending/services";
import { LIMITS_CHANGED } from "@/lib/spending/waiting-step";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin > Spending: the most a service may cost a day and a month
 * (lib/spending/limits.ts). Empty means no limit. Audited like every other
 * admin setting; articles waiting for the service look again at once.
 */
const MAX_USD = 100_000;

/** What was typed as dollars and cents: null for empty, undefined for anything that is no amount. */
function amountOf(typed: unknown): number | null | undefined {
  if (typeof typed !== "string") return undefined;
  const text = typed.trim().replace(/^\$\s*/, "").replace(",", ".");
  if (!text) return null;
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(text)) return undefined;
  const value = Number(text);
  return value > 0 && value <= MAX_USD ? value : undefined;
}

const named = (value: number | null) => (value === null ? "no limit" : `$${value.toFixed(2)}`);

export async function setServiceLimit(input: { service: string; daily: string; monthly: string }): Promise<ActionResult<{ dailyUsd: number | null; monthlyUsd: number | null }>> {
  const admin = await requireAdmin();
  const service = input?.service;
  if (!isServiceId(service)) return { ok: false, error: "This service is not on the list." };
  const dailyUsd = amountOf(input.daily);
  const monthlyUsd = amountOf(input.monthly);
  if (dailyUsd === undefined || monthlyUsd === undefined) {
    return { ok: false, error: `Enter an amount in US dollars from 0.01 to ${MAX_USD.toLocaleString("en-US")}, or leave the field empty for no limit.` };
  }
  if (dailyUsd !== null && monthlyUsd !== null && dailyUsd > monthlyUsd) return { ok: false, error: "The daily limit is higher than the monthly one. Lower it, or raise the monthly limit." };
  const now = new Date();
  const row = { dailyUsd: dailyUsd?.toFixed(2) ?? null, monthlyUsd: monthlyUsd?.toFixed(2) ?? null, updatedBy: admin.email, updatedAt: now };
  try {
    await db.transaction(async (tx) => {
      await tx.insert(serviceSpendLimits).values({ service, ...row }).onConflictDoUpdate({ target: serviceSpendLimits.service, set: row });
      // The new limit gets its own emails at 80% and at 100%.
      await forgetLimitNotices(service, now, tx);
      await recordAdminAction(
        {
          actorEmail: admin.email,
          action: "spending.limit_changed",
          targetType: "service_spend_limit",
          targetId: service,
          summary: `${SERVICE_LABEL[service]}: daily ${named(dailyUsd)}, monthly ${named(monthlyUsd)}`,
          detail: { service, dailyUsd, monthlyUsd },
        },
        tx,
      );
    });
  } catch (error) {
    console.error("[spending] the limit could not be saved", error instanceof Error ? error.message : error);
    return { ok: false, error: "The limit could not be saved. Nothing was changed; try again in a minute." };
  }
  forgetSpendingCache();
  // Waiting articles look again now instead of at their next try. They do so on their own in any case.
  await queueJob({ name: LIMITS_CHANGED, data: { service } }).catch(() => undefined);
  revalidatePath("/admin/spending");
  return { ok: true, data: { dailyUsd, monthlyUsd } };
}
