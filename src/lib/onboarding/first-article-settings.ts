import { inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * "First article in minutes" (Daniel, 2026-12-02: "We have new website
 * subscribed today, but after hours of waiting there is no article in
 * Partner Network - we want article ready in minutes"). Two switches:
 *
 *   auto_free     ON unless switched off. A new website starts the Free plan by itself when its
 *                 analysis finishes, unless it already has a plan, a trial or
 *                 a checkout under way (lib/plans/auto-free.ts). Until then a
 *                 customer who stopped at the plan step had nothing written
 *                 (seven websites between 11 Nov and 1 Dec).
 *   auto_release  OFF unless an administrator switches it on (Daniel,
 *                 2026-12-15, for the third time: "We want all manual
 *                 reviewing for now, don't auto approve. All articles passes
 *                 the Partner Network review"). It was on by default from 2
 *                 to 16 Dec, so it kept approving although nobody had switched
 *                 it on. On, a website's FIRST article that passes every
 *                 automatic check is approved by RepGet itself (lib/articles/
 *                 first-article-release.ts). Off, every article waits for a
 *                 person; the team is emailed as soon as one is written
 *                 (lib/articles/team-notify.ts).
 *
 * WHERE: Admin -> Websites, "First article" (credit_settings rows
 * first_article:auto_free and first_article:auto_release, 1 = on, 0 = off).
 * Without a row, the environment can switch auto_free off
 * (FIRST_ARTICLE_AUTO_FREE = "off"); auto_release is off whatever the
 * environment says, so only a saved row - a person's choice - can approve
 * articles without a person. No migration: credit_settings already holds the
 * admin's other no-deploy settings.
 */

export type FirstArticleSetting = "auto_free" | "auto_release";

export const FIRST_ARTICLE_SETTINGS: readonly FirstArticleSetting[] = ["auto_free", "auto_release"];

export const firstArticleSettingKey = (setting: FirstArticleSetting) => `first_article:${setting}`;

type Env = Record<string, string | undefined>;

/** The value without an admin row: auto_release is off; auto_free is on unless the environment says "off". */
export function envDefault(setting: FirstArticleSetting, env: Env = process.env): boolean {
  if (setting === "auto_release") return false;
  const raw = env.FIRST_ARTICLE_AUTO_FREE?.trim().toLowerCase();
  return !(raw === "off" || raw === "0" || raw === "false");
}

/** A stored row wins; without one, the default (envDefault). */
export function resolveSetting(setting: FirstArticleSetting, stored: number | undefined, env: Env = process.env): boolean {
  if (stored !== undefined) return stored > 0;
  return envDefault(setting, env);
}

export type FirstArticleSettingsState = Record<FirstArticleSetting, { on: boolean; saved: boolean }>;

/** Both switches, and whether an administrator saved each (else env/default). */
export async function readFirstArticleSettings(executor: Pick<Executor, "select"> = db, env: Env = process.env): Promise<FirstArticleSettingsState> {
  const rows = await executor
    .select({ key: creditSettings.key, value: creditSettings.value })
    .from(creditSettings)
    .where(inArray(creditSettings.key, FIRST_ARTICLE_SETTINGS.map(firstArticleSettingKey)));
  const stored = new Map(rows.map((row) => [row.key, row.value]));
  const state = {} as FirstArticleSettingsState;
  for (const setting of FIRST_ARTICLE_SETTINGS) {
    const value = stored.get(firstArticleSettingKey(setting));
    state[setting] = { on: resolveSetting(setting, value, env), saved: value !== undefined };
  }
  return state;
}

export async function firstArticleSettingOn(setting: FirstArticleSetting, executor: Pick<Executor, "select"> = db, env: Env = process.env): Promise<boolean> {
  return (await readFirstArticleSettings(executor, env))[setting].on;
}
