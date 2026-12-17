"use server";

import { addSwitchWebsite, getSwitchControl, removeSwitchWebsite, setSwitchMode, type SwitchAdd, type SwitchControl, type SwitchSetting } from "@/lib/admin/website-switch";
import { LOWER_COST_KEYS } from "@/lib/articles/lower-cost";
import type { SwitchMode } from "@/lib/articles/website-switch";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Spending -> "Lower-cost articles": the setting behind
 * lib/articles/lower-cost.ts (Off, chosen websites, all websites). Every
 * action asks for an administrator and is audited (lib/admin/website-switch.ts).
 */
const SETTING: SwitchSetting = { keys: LOWER_COST_KEYS, name: "lower-cost articles", page: "/admin/spending" };

export async function getLowerCostControl(): Promise<SwitchControl> {
  return getSwitchControl(SETTING);
}

export async function setLowerCostMode(mode: SwitchMode): Promise<ActionResult<SwitchControl>> {
  return setSwitchMode(SETTING, mode);
}

/** Adds one website to the list. `query` is a domain, any address on the website, or the website's id. */
export async function addLowerCostWebsite(query: string): Promise<ActionResult<SwitchAdd>> {
  return addSwitchWebsite(SETTING, query);
}

/** Takes one website off the list. Already off: nothing changes and nothing is logged. */
export async function removeLowerCostWebsite(websiteId: string): Promise<ActionResult<SwitchControl>> {
  return removeSwitchWebsite(SETTING, websiteId);
}
