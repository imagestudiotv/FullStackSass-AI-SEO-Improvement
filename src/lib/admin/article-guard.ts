"use server";

import { addSwitchWebsite, getSwitchControl, removeSwitchWebsite, setSwitchMode, type SwitchAdd, type SwitchControl, type SwitchMatch, type SwitchSetting, type SwitchWebsite } from "@/lib/admin/website-switch";
import { GUARD_KEYS, type GuardMode } from "@/lib/articles/article-guard";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Content performance -> "Safer articles": the setting behind
 * lib/articles/article-guard.ts (Off, chosen websites, all websites). Every
 * action asks for an administrator and is audited (lib/admin/website-switch.ts).
 */
export type ArticleGuardWebsite = SwitchWebsite;
export type ArticleGuardControl = SwitchControl;
export type ArticleGuardMatch = SwitchMatch;
export type ArticleGuardAdd = SwitchAdd;

const SETTING: SwitchSetting = { keys: GUARD_KEYS, name: "safer articles", page: "/admin/content-performance" };

export async function getArticleGuardControl(): Promise<ArticleGuardControl> {
  return getSwitchControl(SETTING);
}

export async function setArticleGuardMode(mode: GuardMode): Promise<ActionResult<ArticleGuardControl>> {
  return setSwitchMode(SETTING, mode);
}

/** Adds one website to the list. `query` is a domain, any address on the website, or the website's id. */
export async function addArticleGuardWebsite(query: string): Promise<ActionResult<ArticleGuardAdd>> {
  return addSwitchWebsite(SETTING, query);
}

/** Takes one website off the list. Already off: nothing changes and nothing is logged. */
export async function removeArticleGuardWebsite(websiteId: string): Promise<ActionResult<ArticleGuardControl>> {
  return removeSwitchWebsite(SETTING, websiteId);
}
