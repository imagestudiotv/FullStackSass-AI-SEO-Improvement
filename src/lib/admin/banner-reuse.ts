"use server";

import { addSwitchWebsite, getSwitchControl, removeSwitchWebsite, setSwitchMode, type SwitchAdd, type SwitchControl, type SwitchSetting } from "@/lib/admin/website-switch";
import { requireAdmin } from "@/lib/admin/guard";
import { bannerReuseCounts, REUSE_BANNER_KEYS, type BannerReuseCounts } from "@/lib/articles/blocks/banner-reuse-store";
import type { SwitchMode } from "@/lib/articles/website-switch";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Spending -> "Reuse article banners": the setting behind
 * lib/articles/blocks/banner-reuse-store.ts (Off, chosen websites, all
 * websites). Every action asks for an administrator and is audited
 * (lib/admin/website-switch.ts).
 */
const SETTING: SwitchSetting = { keys: REUSE_BANNER_KEYS, name: "reuse article banners", page: "/admin/spending" };

export async function getReuseBannersControl(): Promise<SwitchControl> {
  return getSwitchControl(SETTING);
}

export async function setReuseBannersMode(mode: SwitchMode): Promise<ActionResult<SwitchControl>> {
  return setSwitchMode(SETTING, mode);
}

/** Adds one website to the list. `query` is a domain, any address on the website, or the website's id. */
export async function addReuseBannersWebsite(query: string): Promise<ActionResult<SwitchAdd>> {
  return addSwitchWebsite(SETTING, query);
}

/** Takes one website off the list. Already off: nothing changes and nothing is logged. */
export async function removeReuseBannersWebsite(websiteId: string): Promise<ActionResult<SwitchControl>> {
  return removeSwitchWebsite(SETTING, websiteId);
}

/** The last 30 days of it, for the section on Admin > Spending. Null: they could not be read (for example before migration 0142). */
export async function getReuseBannersCounts(): Promise<BannerReuseCounts | null> {
  await requireAdmin();
  try {
    return await bannerReuseCounts(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
  } catch (error) {
    console.error("[admin] the banner reuse counts could not be read", error instanceof Error ? error.message : error);
    return null;
  }
}
