"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { queueJob } from "@/inngest/send";
import { deleteSiteIntelImages } from "@/lib/site-intel/storage";

import { removeForRegenerate } from "./run";
import {
  adminFunnel,
  adminList,
  adminMarkFixed,
  adminSetSuppressed,
  opportunityById,
  readOpportunitySettings,
  writeOpportunitySetting,
  type AdminFilters,
  type AdminRow,
  type Funnel,
} from "./service";
import { daysKey, DAILY_LIMIT_KEY, ENABLED_KEY, kindKey, MAX_DAILY_LIMIT, MAX_DAYS, MAX_PRICE_EUROS, MAX_RUN_CAP_CENTS, priceKey, RUN_CAP_KEY, type OpportunitySettings } from "./settings";
import { afterMobilePathOf, isOpportunityKind } from "./shared";

/**
 * Admin -> Website opportunities: the list, the funnel, the switches and
 * prices, and the actions on one opportunity. Every function checks admin
 * access on the server; every change is written to the admin audit log.
 */

const PATH = "/admin/opportunities";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

export type OpportunitiesAdmin = {
  rows: AdminRow[];
  total: number;
  funnel: Funnel;
  settings: OpportunitySettings;
  keys: { screenshot: boolean; pagespeed: boolean; ai: boolean };
};

export async function getOpportunitiesAdmin(filters: AdminFilters): Promise<OpportunitiesAdmin> {
  await requireAdmin();
  const since = new Date(Date.now() - 90 * 86_400_000);
  const [list, funnel, settings] = await Promise.all([adminList(filters), adminFunnel(since), readOpportunitySettings()]);
  return {
    ...list,
    funnel,
    settings,
    keys: {
      screenshot: Boolean(process.env.SCREENSHOTONE_ACCESS_KEY?.trim() && process.env.SCREENSHOTONE_SECRET_KEY?.trim()),
      pagespeed: Boolean(process.env.PAGESPEED_API_KEY?.trim()),
      ai: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  };
}

export async function getOpportunityForAdmin(id: string) {
  await requireAdmin();
  return opportunityById(id);
}

async function audit(email: string, action: Parameters<typeof recordAdminAction>[0]["action"], targetId: string | null, summary: string, detail?: Record<string, unknown>, organizationId?: string | null) {
  await recordAdminAction({ actorEmail: email, action, targetType: "website_opportunity", targetId, organizationId: organizationId ?? null, summary, detail: detail ?? null });
}

/** Removes it (its pictures too) and looks at the website again, outside the pacing. */
export async function regenerateOpportunity(id: string): Promise<Result> {
  const admin = await requireAdmin();
  const row = await opportunityById(id);
  if (!row) return { ok: false, error: "That opportunity no longer exists." };
  await audit(admin.email, "opportunity.regenerated", row.id, `Regenerated a ${row.kind} opportunity`, { websiteId: row.websiteId, kind: row.kind, headline: row.headline }, row.organizationId);
  const removed = await removeForRegenerate(row.id);
  if (!removed) return { ok: false, error: "That opportunity no longer exists." };
  await deleteSiteIntelImages([row.beforeDesktopPath, row.beforeMobilePath, row.afterPath, afterMobilePathOf(row)].filter((path): path is string => Boolean(path))).catch(() => false);
  await queueJob({ name: "opportunities/website.scan", data: { websiteId: row.websiteId, trigger: "admin" } });
  revalidatePath(PATH);
  return { ok: true };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Looks at one website now (the switch, the opt-out and the keys still apply). */
export async function scanWebsiteNow(websiteId: string): Promise<Result> {
  const admin = await requireAdmin();
  const id = websiteId.trim();
  if (!UUID.test(id)) return { ok: false, error: "Paste a website id." };
  await audit(admin.email, "opportunity.regenerated", null, "Asked for a new look at a website", { websiteId: id });
  await queueJob({ name: "opportunities/website.scan", data: { websiteId: id, trigger: "admin" } });
  revalidatePath(PATH);
  return { ok: true };
}

export async function setOpportunitySuppressed(id: string, suppressed: boolean): Promise<Result> {
  const admin = await requireAdmin();
  const row = await adminSetSuppressed(id, suppressed);
  if (!row) return { ok: false, error: "That opportunity no longer exists." };
  await audit(admin.email, suppressed ? "opportunity.suppressed" : "opportunity.unsuppressed", row.id, `${suppressed ? "Hid" : "Showed again"} a ${row.kind} opportunity`, { websiteId: row.websiteId }, row.organizationId);
  revalidatePath(PATH);
  return { ok: true };
}

export async function markOpportunityFixed(id: string): Promise<Result> {
  const admin = await requireAdmin();
  const row = await adminMarkFixed(id);
  if (!row) return { ok: false, error: "Already fixed, or no longer there." };
  await audit(admin.email, "opportunity.marked_fixed", row.id, `Marked a ${row.kind} opportunity fixed`, { websiteId: row.websiteId }, row.organizationId);
  revalidatePath(PATH);
  return { ok: true };
}

export type SettingChange =
  | { setting: "enabled"; value: boolean }
  | { setting: "kind"; kind: string; value: boolean }
  | { setting: "price"; kind: string; euros: number | null; days: number | null }
  | { setting: "daily_limit"; value: number | null }
  | { setting: "run_cap"; cents: number | null };

const whole = (value: number | null, max: number) => value === null || (Number.isInteger(value) && value >= 0 && value <= max);

export async function saveOpportunitySetting(change: SettingChange): Promise<Result> {
  const admin = await requireAdmin();
  const before = await readOpportunitySettings();
  let summary: string;
  switch (change.setting) {
    case "enabled":
      await writeOpportunitySetting(ENABLED_KEY, change.value ? 1 : 0, admin.email);
      summary = `Website opportunities: ${before.enabled ? "on" : "off"} -> ${change.value ? "on" : "off"}`;
      break;
    case "kind":
      if (!isOpportunityKind(change.kind)) return { ok: false, error: "Unknown kind." };
      await writeOpportunitySetting(kindKey(change.kind), change.value ? 1 : 0, admin.email);
      summary = `Opportunity kind ${change.kind}: ${change.value ? "on" : "off"}`;
      break;
    case "price":
      if (!isOpportunityKind(change.kind)) return { ok: false, error: "Unknown kind." };
      if (!whole(change.euros, MAX_PRICE_EUROS) || !whole(change.days, MAX_DAYS)) return { ok: false, error: `Whole euros up to ${MAX_PRICE_EUROS}, and days up to ${MAX_DAYS}.` };
      await writeOpportunitySetting(priceKey(change.kind), change.euros || null, admin.email);
      await writeOpportunitySetting(daysKey(change.kind), change.days || null, admin.email);
      summary = `Opportunity price for ${change.kind}: ${change.euros ? `EUR ${change.euros}${change.days ? `, ${change.days} days` : ""}` : "hidden"}`;
      break;
    case "daily_limit":
      if (!whole(change.value, MAX_DAILY_LIMIT)) return { ok: false, error: `A whole number from 0 to ${MAX_DAILY_LIMIT}.` };
      await writeOpportunitySetting(DAILY_LIMIT_KEY, change.value, admin.email);
      summary = `Opportunity websites per day: ${before.dailyLimit} -> ${change.value ?? "default"}`;
      break;
    case "run_cap":
      if (!whole(change.cents, MAX_RUN_CAP_CENTS)) return { ok: false, error: `Whole cents from 0 to ${MAX_RUN_CAP_CENTS}.` };
      await writeOpportunitySetting(RUN_CAP_KEY, change.cents, admin.email);
      summary = `Opportunity cost cap per run: ${before.runCapCents}c -> ${change.cents ?? "default"}c`;
      break;
    default:
      return { ok: false, error: "Unknown setting." };
  }
  await audit(admin.email, "opportunity.settings_saved", null, summary, { change });
  revalidatePath(PATH);
  return { ok: true };
}
