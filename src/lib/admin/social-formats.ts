"use server";

import { inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { platformControls } from "@/lib/db/schema";
import { PINTEREST_ALT_CONTROL_KEY, SOCIAL_FORMAT_CONTROL_KEYS, SOCIAL_FORMATS_CONTROL_KEY, type SocialFormatControlKey } from "@/lib/social/capabilities";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Social posting: the two switches of Daniel's ticket of 2026-12-12
 * (lib/social/capabilities.ts), both OFF until an administrator turns them on.
 *
 *  - social_formats_v2: slides to Pinterest (a carousel Pin of 5; 2026-12-22), LinkedIn, Threads, X (a reply thread),
 *    Bluesky and YouTube (a slideshow Short), not TikTok; videos to Threads
 *    and Bluesky.
 *  - pinterest_alt_text: a Pin's AI-written alt text and its board in Review
 *    & publish, and the alt text sent with the Pin.
 */

export type SocialFormatControl = {
  key: SocialFormatControlKey;
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: Date | null;
};

const LABELS: Record<SocialFormatControlKey, string> = {
  [SOCIAL_FORMATS_CONTROL_KEY]: "the new slide and video platforms",
  [PINTEREST_ALT_CONTROL_KEY]: "Pinterest alt text and boards in Review & publish",
};

const isKey = (key: unknown): key is SocialFormatControlKey =>
  typeof key === "string" && (SOCIAL_FORMAT_CONTROL_KEYS as readonly string[]).includes(key);

/** Both switches, a missing row as off. */
export async function getSocialFormatControls(): Promise<SocialFormatControl[]> {
  await requireAdmin();
  const rows = await db
    .select({ key: platformControls.key, enabled: platformControls.enabled, updatedBy: platformControls.updatedBy, updatedAt: platformControls.updatedAt })
    .from(platformControls)
    .where(inArray(platformControls.key, [...SOCIAL_FORMAT_CONTROL_KEYS]));
  return SOCIAL_FORMAT_CONTROL_KEYS.map((key) => {
    const row = rows.find((item) => item.key === key);
    return { key, enabled: row?.enabled === true, updatedBy: row?.updatedBy ?? null, updatedAt: row?.updatedAt ?? null };
  });
}

/** Turns one of the two switches on or off, recorded in the audit log. */
export async function setSocialFormatSwitch(key: string, enabled: boolean): Promise<ActionResult<{ enabled: boolean }>> {
  const admin = await requireAdmin();
  if (!isKey(key)) return { ok: false, error: "Unknown switch." };
  const on = enabled === true;
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(platformControls)
      .values({ key, enabled: on, updatedBy: admin.email, updatedAt: now })
      .onConflictDoUpdate({ target: platformControls.key, set: { enabled: on, updatedBy: admin.email, updatedAt: now } });
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "platform.control_changed",
        targetType: "platform_control",
        targetId: key,
        summary: `Turned ${LABELS[key]} ${on ? "on" : "off"}`,
        detail: { key, enabled: on },
      },
      tx,
    );
  });
  revalidatePath("/admin/social-posting");
  return { ok: true, data: { enabled: on } };
}
