"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { queueJob } from "@/inngest/send";
import { deleteSiteIntelImages } from "@/lib/site-intel/storage";

import { whyNone, type TodaysSelection } from "./eligibility";
import { isScannableWebsite } from "./own-website";
import { removeForRegenerate } from "./run";
import {
  adminFunnel,
  adminList,
  adminMarkFixed,
  adminSetSuppressed,
  opportunityById,
  opportunityWithDomain,
  recentRuns,
  websitesByIdOrDomain,
  readOpportunitySettings,
  writeOpportunitySetting,
  type AdminFilters,
  type AdminRow,
  type Funnel,
  type NotWebsites,
  type RecentRun,
} from "./service";
import { AUTOMATIC_KEY, daysKey, DAILY_LIMIT_KEY, ENABLED_KEY, kindKey, MAX_DAILY_LIMIT, MAX_DAYS, MAX_MIN_AGE_DAYS, MAX_PRICE_EUROS, MAX_RUN_CAP_CENTS, MIN_AGE_KEY, priceKey, RUN_CAP_KEY, type OpportunitySettings } from "./settings";
import { isOpportunityKind, isTestRow, picturePathsOf } from "./shared";
import { lastAutomaticScan, planTodaysScans, queueTodaysScans } from "./today";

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
  /** Earlier findings on addresses that are not websites, left out of the list. */
  notWebsites: NotWebsites;
  funnel: Funnel;
  settings: OpportunitySettings;
  keys: { screenshot: boolean; pagespeed: boolean; ai: boolean };
  /** What "Run today's scans now" would do, read without starting anything. Null when it could not be read. */
  today: (Omit<TodaysSelection, "websiteIds"> & { toQueue: number; alreadyQueued: number; why: string | null }) | null;
  lastScan: Awaited<ReturnType<typeof lastAutomaticScan>>;
  /** The last scans and how each ended. Null when they could not be read. */
  runs: RecentRun[] | null;
};

export async function getOpportunitiesAdmin(filters: AdminFilters): Promise<OpportunitiesAdmin> {
  await requireAdmin();
  const since = new Date(Date.now() - 90 * 86_400_000);
  const unread = (what: string) => (error: unknown) => {
    console.error(`[opportunities] could not read ${what}`, error);
    return null;
  };
  const [list, funnel, settings, today, lastScan, runs] = await Promise.all([
    adminList(filters),
    adminFunnel(since),
    readOpportunitySettings(),
    planTodaysScans()
      .then(({ selection, toQueue, alreadyQueued }) => ({ ...selection, websiteIds: undefined, toQueue: toQueue.length, alreadyQueued, why: whyNone(selection) }))
      .catch(unread("today's selection")),
    lastAutomaticScan().catch(unread("the last automatic scan")),
    recentRuns().catch(unread("the last scans")),
  ]);
  return {
    ...list,
    funnel,
    settings,
    today,
    lastScan,
    runs,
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

const notAWebsite = (domain: string) => `${domain} is a page on another platform or a share link, not a website. It is not looked at, so it costs nothing.`;

/** Removes it (its pictures too) and looks at the website again, outside the pacing. */
export async function regenerateOpportunity(id: string): Promise<Result> {
  const admin = await requireAdmin();
  const found = await opportunityWithDomain(id);
  if (!found) return { ok: false, error: "That opportunity no longer exists." };
  const { row } = found;
  if (!isScannableWebsite(found.domain)) return { ok: false, error: notAWebsite(found.domain) };
  // A test's finding is tested again: a real scan would tell the website's owner.
  if (isTestRow(row)) return scanWebsiteNow(row.websiteId, { test: true });
  await audit(admin.email, "opportunity.regenerated", row.id, `Regenerated a ${row.kind} opportunity`, { websiteId: row.websiteId, kind: row.kind, headline: row.headline }, row.organizationId);
  const removed = await removeForRegenerate(row.id);
  if (!removed) return { ok: false, error: "That opportunity no longer exists." };
  await deleteSiteIntelImages(picturePathsOf(row)).catch(() => false);
  await queueJob({ name: "opportunities/website.scan", data: { websiteId: row.websiteId, trigger: "admin" } });
  revalidatePath(PATH);
  return { ok: true };
}

/**
 * Looks at one website now, by its id or its address (the switch, the opt-out
 * and the keys still apply). `test`: every kind is looked for, also those
 * switched off; what is found is listed here only, and its owner is not told.
 */
export async function scanWebsiteNow(website: string, options: { test?: boolean } = {}): Promise<Result> {
  const admin = await requireAdmin();
  const test = options.test === true;
  const found = await websitesByIdOrDomain(website);
  if (found.length === 0) return { ok: false, error: "No website with that address or id." };
  if (found.length > 1) return { ok: false, error: `${found.length} websites use that address. Paste the id of one: ${found.map((item) => item.id).join(", ")}` };
  const [{ id, domain }] = found;
  if (!isScannableWebsite(domain)) return { ok: false, error: notAWebsite(domain) };
  await audit(admin.email, "opportunity.regenerated", null, test ? `Test scan of ${domain} (its owner is not told)` : "Asked for a new look at a website", { websiteId: id, test });
  await queueJob({ name: "opportunities/website.scan", data: { websiteId: id, trigger: test ? "test" : "admin" } });
  revalidatePath(PATH);
  return { ok: true };
}

const websitesText = (n: number) => `${n} ${n === 1 ? "website" : "websites"}`;

/**
 * "Run today's scans now": the daily job's own selection, queued at once.
 * Each scan has the daily job's id for that website and day, so a second
 * press, or the job itself, does not scan a website twice.
 */
export async function runTodaysScans(): Promise<Result<{ queued: number; message: string }>> {
  const admin = await requireAdmin();
  try {
    const now = new Date();
    const { selection, toQueue, alreadyQueued } = await planTodaysScans(now);
    const why = whyNone(selection);
    if (why) return { ok: true, queued: 0, message: `Nothing queued. ${why}` };
    if (toQueue.length === 0) return { ok: true, queued: 0, message: `Nothing new queued: ${websitesText(alreadyQueued)} already queued today, results appear below as each finishes.` };
    await audit(admin.email, "opportunity.scans_started", null, `Started today's website scans: ${websitesText(toQueue.length)}`, { websiteIds: toQueue, alreadyQueued });
    const { waiting } = await queueTodaysScans(toQueue, now);
    revalidatePath(PATH);
    return {
      ok: true,
      queued: toQueue.length,
      message: [
        `${websitesText(toQueue.length)} queued${alreadyQueued ? ` (${alreadyQueued} more already queued today)` : ""}. Two are scanned at a time; what is found appears below.`,
        waiting ? `${waiting} of them not sent to the job queue yet: they follow by themselves within minutes.` : null,
      ]
        .filter(Boolean)
        .join(" "),
    };
  } catch (error) {
    console.error("[opportunities] today's scans could not be queued", error);
    return { ok: false, error: `Could not queue the scans: ${(error instanceof Error ? error.message : "unknown error").slice(0, 200)}` };
  }
}

export async function setOpportunitySuppressed(id: string, suppressed: boolean): Promise<Result> {
  const admin = await requireAdmin();
  const row = await adminSetSuppressed(id, suppressed);
  if (!row) return { ok: false, error: "That opportunity no longer exists, or it is a test's: those stay hidden." };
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
  | { setting: "automatic"; value: boolean }
  | { setting: "kind"; kind: string; value: boolean }
  | { setting: "price"; kind: string; euros: number | null; days: number | null }
  | { setting: "daily_limit"; value: number | null }
  | { setting: "min_age"; value: number | null }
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
    case "automatic":
      await writeOpportunitySetting(AUTOMATIC_KEY, change.value ? 1 : 0, admin.email);
      summary = `Automatic scans for customers: ${before.automatic ? "on" : "off"} -> ${change.value ? "on" : "off"}`;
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
    case "min_age":
      if (!whole(change.value, MAX_MIN_AGE_DAYS)) return { ok: false, error: `A whole number from 0 to ${MAX_MIN_AGE_DAYS}.` };
      await writeOpportunitySetting(MIN_AGE_KEY, change.value, admin.email);
      summary = `Days before a website's first scan: ${before.minAgeDays} -> ${change.value ?? "default"}`;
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
