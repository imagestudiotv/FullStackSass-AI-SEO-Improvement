import "server-only";

import { inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { PINTEREST_ALT_CONTROL_KEY, SOCIAL_FORMAT_CONTROL_KEYS, SOCIAL_FORMATS_CONTROL_KEY, SWITCHES_OFF, type SocialFormatSwitches } from "./capabilities";

/**
 * The two Admin switches of 2026-12-12 (lib/social/capabilities.ts), read
 * where publishing decides what to send and where the windows are drawn. A
 * missing row is OFF, and so is a failed read: then everything is sent as
 * before.
 */
export async function readSocialFormatSwitches(executor: Executor = db): Promise<SocialFormatSwitches> {
  try {
    const rows = await executor
      .select({ key: platformControls.key, enabled: platformControls.enabled })
      .from(platformControls)
      .where(inArray(platformControls.key, [...SOCIAL_FORMAT_CONTROL_KEYS]));
    const on = (key: string) => rows.some((row) => row.key === key && row.enabled);
    return { formatsV2: on(SOCIAL_FORMATS_CONTROL_KEY), pinterestAlt: on(PINTEREST_ALT_CONTROL_KEY) };
  } catch (error) {
    console.error("[social] the format switches could not be read; both treated as off", error);
    return SWITCHES_OFF;
  }
}
