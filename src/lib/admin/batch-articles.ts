"use server";

import { addSwitchWebsite, getSwitchControl, removeSwitchWebsite, setSwitchMode, type SwitchAdd, type SwitchControl, type SwitchSetting } from "@/lib/admin/website-switch";
import { BATCH_ARTICLE_KEYS } from "@/lib/articles/batch-articles";
import type { SwitchMode } from "@/lib/articles/website-switch";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Spending -> "Half-price daily articles": the setting behind
 * lib/articles/batch-articles.ts (Off, chosen websites, all websites). Every
 * action asks for an administrator and is audited (lib/admin/website-switch.ts).
 */
const SETTING: SwitchSetting = { keys: BATCH_ARTICLE_KEYS, name: "half-price daily articles", page: "/admin/spending" };

export async function getBatchArticlesControl(): Promise<SwitchControl> {
  return getSwitchControl(SETTING);
}

export async function setBatchArticlesMode(mode: SwitchMode): Promise<ActionResult<SwitchControl>> {
  return setSwitchMode(SETTING, mode);
}

/** Adds one website to the list. `query` is a domain, any address on the website, or the website's id. */
export async function addBatchArticlesWebsite(query: string): Promise<ActionResult<SwitchAdd>> {
  return addSwitchWebsite(SETTING, query);
}

/** Takes one website off the list. Already off: nothing changes and nothing is logged. */
export async function removeBatchArticlesWebsite(websiteId: string): Promise<ActionResult<SwitchControl>> {
  return removeSwitchWebsite(SETTING, websiteId);
}
