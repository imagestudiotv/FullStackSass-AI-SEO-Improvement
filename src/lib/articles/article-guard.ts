import "server-only";

import { inArray, like, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * THE SWITCH for the safer article writer (ticket of 2026-12-16): Off, chosen
 * websites, or all websites. Three kinds of platform_controls rows, so no
 * migration is needed:
 *
 *   article_guard:all              on: every website
 *   article_guard:chosen           on: the websites listed below
 *   article_guard:site:<id>        one per chosen website
 *
 * A missing row is OFF, so the day this ships nothing changes. "Chosen" with
 * no website listed is nobody, never everybody. Going back to Off keeps the
 * list, so the same websites can be chosen again.
 *
 * Read once per article, in the generation job's first step, and kept with
 * that run (brief.guarded). An article written under it carries its own
 * assessment (lib/articles/assessment.ts), which keeps holding the article
 * whatever the switch says later.
 */
export const GUARD_ALL_KEY = "article_guard:all";
export const GUARD_CHOSEN_KEY = "article_guard:chosen";
export const GUARD_SITE_PREFIX = "article_guard:site:";

export type GuardMode = "off" | "chosen" | "all";
export type GuardSettings = { mode: GuardMode; websiteIds: string[] };

/** The rows as settings. Pure. "All" wins over "chosen". */
export function guardSettingsFrom(rows: { key: string; enabled: boolean }[]): GuardSettings {
  const on = new Set(rows.filter((row) => row.enabled).map((row) => row.key));
  const websiteIds = [...on].filter((key) => key.startsWith(GUARD_SITE_PREFIX)).map((key) => key.slice(GUARD_SITE_PREFIX.length)).filter(Boolean);
  return { mode: on.has(GUARD_ALL_KEY) ? "all" : on.has(GUARD_CHOSEN_KEY) ? "chosen" : "off", websiteIds };
}

export function guardCovers(settings: GuardSettings, websiteId: string): boolean {
  if (!websiteId) return false;
  return settings.mode === "all" || (settings.mode === "chosen" && settings.websiteIds.includes(websiteId));
}

export async function readGuardSettings(executor: Pick<Executor, "select"> = db): Promise<GuardSettings> {
  const rows = await executor
    .select({ key: platformControls.key, enabled: platformControls.enabled })
    .from(platformControls)
    .where(or(inArray(platformControls.key, [GUARD_ALL_KEY, GUARD_CHOSEN_KEY]), like(platformControls.key, `${GUARD_SITE_PREFIX}%`)));
  return guardSettingsFrom(rows);
}

/**
 * Whether this website's articles, topics and checks use the safer rules.
 * Throws when the switch cannot be read: the calling step is retried rather
 * than an article being written by a guess.
 */
export async function articleGuardOn(websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  const rows = await executor
    .select({ key: platformControls.key, enabled: platformControls.enabled })
    .from(platformControls)
    .where(inArray(platformControls.key, [GUARD_ALL_KEY, GUARD_CHOSEN_KEY, `${GUARD_SITE_PREFIX}${websiteId}`]));
  return guardCovers(guardSettingsFrom(rows), websiteId);
}
