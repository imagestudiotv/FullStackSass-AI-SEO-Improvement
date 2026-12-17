import "server-only";

import { inArray, like, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * An administrator's setting that is Off, on for chosen websites, or on for
 * all websites ("Safer articles", "Lower-cost articles"). Three kinds of
 * platform_controls rows: <name>:all, <name>:chosen and <name>:site:<id>.
 *
 * A missing row is OFF. "Chosen" with no website listed is nobody, never
 * everybody. Going back to Off keeps the list, so the same websites can be
 * chosen again.
 */
export type SwitchMode = "off" | "chosen" | "all";
export type SwitchSettings = { mode: SwitchMode; websiteIds: string[] };
export type SwitchKeys = { name: string; all: string; chosen: string; sitePrefix: string };

export const switchKeys = (name: string): SwitchKeys => ({ name, all: `${name}:all`, chosen: `${name}:chosen`, sitePrefix: `${name}:site:` });

/** The rows as settings. Pure. "All" wins over "chosen". */
export function switchSettingsFrom(rows: { key: string; enabled: boolean }[], keys: SwitchKeys): SwitchSettings {
  const on = new Set(rows.filter((row) => row.enabled).map((row) => row.key));
  const websiteIds = [...on].filter((key) => key.startsWith(keys.sitePrefix)).map((key) => key.slice(keys.sitePrefix.length)).filter(Boolean);
  return { mode: on.has(keys.all) ? "all" : on.has(keys.chosen) ? "chosen" : "off", websiteIds };
}

export function switchCovers(settings: SwitchSettings, websiteId: string): boolean {
  if (!websiteId) return false;
  return settings.mode === "all" || (settings.mode === "chosen" && settings.websiteIds.includes(websiteId));
}

/** Every row of one setting. */
export const switchRows = (keys: SwitchKeys) => or(inArray(platformControls.key, [keys.all, keys.chosen]), like(platformControls.key, `${keys.sitePrefix}%`));

export async function readSwitch(keys: SwitchKeys, executor: Pick<Executor, "select"> = db): Promise<SwitchSettings> {
  return switchSettingsFrom(await executor.select({ key: platformControls.key, enabled: platformControls.enabled }).from(platformControls).where(switchRows(keys)), keys);
}

/** Whether the setting covers this website. Throws when it cannot be read: the caller decides what that means. */
export async function switchOn(keys: SwitchKeys, websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  const rows = await executor
    .select({ key: platformControls.key, enabled: platformControls.enabled })
    .from(platformControls)
    .where(inArray(platformControls.key, [keys.all, keys.chosen, `${keys.sitePrefix}${websiteId}`]));
  return switchCovers(switchSettingsFrom(rows, keys), websiteId);
}
