import { eq, inArray, like } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * "Index with SpeedyIndex" (client, 2026-12-08): an administrator's switch,
 * per website, that has its live articles sent to Google through SpeedyIndex
 * although the website is on the Free plan (or has no plan). Automatic
 * indexing is otherwise paid automation (lib/indexing/run.ts submitQueued);
 * the client chooses the Free websites worth indexing - for example one that
 * published a RepGet article on its own blog with the "Powered by RepGet"
 * credit.
 *
 * Stored like the other per-website admin numbers (lib/publishing/daily-cap.ts),
 * in credit_settings: `speedyindex_free:<websiteId>` = 1 on, 0 or no row off.
 * No migration, and a deleted website's row is harmless. Set in Admin ->
 * Websites (lib/admin/indexing-override.ts), audit-logged.
 */
export const INDEX_OVERRIDE_PREFIX = "speedyindex_free:";

export const indexOverrideKey = (websiteId: string) => `${INDEX_OVERRIDE_PREFIX}${websiteId}`;

/** The websites among these with the switch on. */
export async function indexOverrides(websiteIds: string[], executor: Executor = db): Promise<Set<string>> {
  if (websiteIds.length === 0) return new Set();
  const rows = await executor
    .select({ key: creditSettings.key, value: creditSettings.value })
    .from(creditSettings)
    .where(inArray(creditSettings.key, websiteIds.map(indexOverrideKey)));
  return new Set(rows.filter((row) => row.value > 0).map((row) => row.key.slice(INDEX_OVERRIDE_PREFIX.length)));
}

export async function hasIndexOverride(websiteId: string, executor: Executor = db): Promise<boolean> {
  const [row] = await executor.select({ value: creditSettings.value }).from(creditSettings).where(eq(creditSettings.key, indexOverrideKey(websiteId)));
  return (row?.value ?? 0) > 0;
}

/** Every website with the switch on, for Admin -> Websites. */
export async function listIndexOverrides(executor: Executor = db): Promise<{ websiteId: string; domain: string; updatedBy: string | null; updatedAt: Date }[]> {
  const rows = await executor
    .select({ key: creditSettings.key, value: creditSettings.value, updatedBy: creditSettings.updatedBy, updatedAt: creditSettings.updatedAt })
    .from(creditSettings)
    .where(like(creditSettings.key, `${INDEX_OVERRIDE_PREFIX}%`));
  const on = rows.filter((row) => row.value > 0);
  if (on.length === 0) return [];
  const byId = new Map(on.map((row) => [row.key.slice(INDEX_OVERRIDE_PREFIX.length), row]));
  const sites = await executor.select({ id: websites.id, domain: websites.domain }).from(websites).where(inArray(websites.id, [...byId.keys()]));
  return sites
    .map((site) => ({ websiteId: site.id, domain: site.domain, updatedBy: byId.get(site.id)!.updatedBy, updatedAt: byId.get(site.id)!.updatedAt }))
    .sort((a, b) => a.domain.localeCompare(b.domain));
}
