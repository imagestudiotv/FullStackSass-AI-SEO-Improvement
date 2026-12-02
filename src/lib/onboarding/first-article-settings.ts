import { inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { creditSettings } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * "First article in minutes" (Daniel, 2026-12-02: "We have new website
 * subscribed today, but after hours of waiting there is no article in
 * Partner Network - we want article ready in minutes"). Two switches, both ON
 * unless switched off:
 *
 *   auto_free     A new website starts the Free plan by itself when its
 *                 analysis finishes, unless it already has a plan, a trial or
 *                 a checkout under way (lib/plans/auto-free.ts). Until then a
 *                 customer who stopped at the plan step had nothing written
 *                 (seven websites between 11 Nov and 1 Dec).
 *   auto_release  A website's FIRST article that passes every automatic check
 *                 is approved by RepGet itself and goes out at once, instead
 *                 of waiting in the team's review queue (lib/articles/
 *                 first-article-release.ts). One that fails a check is held and
 *                 the team is emailed at once, as before. 30 Nov: written in
 *                 two minutes, held seven hours for a person.
 *
 * WHERE: Admin -> Websites, "First article" (credit_settings rows
 * first_article:auto_free and first_article:auto_release, 1 = on, 0 = off).
 * Without a row, the environment decides (FIRST_ARTICLE_AUTO_FREE,
 * FIRST_ARTICLE_AUTO_RELEASE = "off" to switch off), else ON. No migration:
 * credit_settings already holds the admin's other no-deploy settings.
 */

export type FirstArticleSetting = "auto_free" | "auto_release";

export const FIRST_ARTICLE_SETTINGS: readonly FirstArticleSetting[] = ["auto_free", "auto_release"];

export const firstArticleSettingKey = (setting: FirstArticleSetting) => `first_article:${setting}`;

const ENV_NAME: Record<FirstArticleSetting, string> = {
  auto_free: "FIRST_ARTICLE_AUTO_FREE",
  auto_release: "FIRST_ARTICLE_AUTO_RELEASE",
};

type Env = Record<string, string | undefined>;

/** The value without an admin row: the environment's "off", else on. */
export function envDefault(setting: FirstArticleSetting, env: Env = process.env): boolean {
  const raw = env[ENV_NAME[setting]]?.trim().toLowerCase();
  return !(raw === "off" || raw === "0" || raw === "false");
}

/** A stored row wins; without one, the environment; else on. */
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
