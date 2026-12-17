import "server-only";

import { db } from "@/lib/db";
import type { Executor } from "@/lib/db/types";
import { readSwitch, switchCovers, switchKeys, switchOn, switchSettingsFrom, type SwitchMode, type SwitchSettings } from "./website-switch";

/**
 * THE SWITCH for the safer article writer (ticket of 2026-12-16): Off, chosen
 * websites, or all websites (lib/articles/website-switch.ts). Three kinds of
 * platform_controls rows, so no migration is needed:
 *
 *   article_guard:all              on: every website
 *   article_guard:chosen           on: the websites listed below
 *   article_guard:site:<id>        one per chosen website
 *
 * Read once per article, in the generation job's first step, and kept with
 * that run (brief.guarded). An article written under it carries its own
 * assessment (lib/articles/assessment.ts), which keeps holding the article
 * whatever the switch says later.
 */
export const GUARD_KEYS = switchKeys("article_guard");
export const GUARD_ALL_KEY = GUARD_KEYS.all;
export const GUARD_CHOSEN_KEY = GUARD_KEYS.chosen;
export const GUARD_SITE_PREFIX = GUARD_KEYS.sitePrefix;

export type GuardMode = SwitchMode;
export type GuardSettings = SwitchSettings;

export const guardSettingsFrom = (rows: { key: string; enabled: boolean }[]): GuardSettings => switchSettingsFrom(rows, GUARD_KEYS);
export const guardCovers = (settings: GuardSettings, websiteId: string): boolean => switchCovers(settings, websiteId);
export const readGuardSettings = (executor: Pick<Executor, "select"> = db): Promise<GuardSettings> => readSwitch(GUARD_KEYS, executor);

/**
 * Whether this website's articles, topics and checks use the safer rules.
 * Throws when the switch cannot be read: the calling step is retried rather
 * than an article being written by a guess.
 */
export const articleGuardOn = (websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> => switchOn(GUARD_KEYS, websiteId, executor);
