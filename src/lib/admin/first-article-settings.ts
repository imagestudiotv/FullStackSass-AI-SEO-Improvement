"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { creditSettings } from "@/lib/db/schema";
import { FIRST_ARTICLE_SETTINGS, firstArticleSettingKey, readFirstArticleSettings, type FirstArticleSetting } from "@/lib/onboarding/first-article-settings";

/**
 * Admin -> Websites, "First article": switches the automatic Free start and
 * the first article's automatic release on or off, without a deploy
 * (lib/onboarding/first-article-settings.ts). Audited. Takes effect at once:
 * the next analysis, sweep or written article reads it.
 */
export async function setFirstArticleSetting(
  setting: FirstArticleSetting,
  on: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (!FIRST_ARTICLE_SETTINGS.includes(setting)) return { ok: false, error: "Unknown setting." };
  const before = (await readFirstArticleSettings())[setting].on;
  const key = firstArticleSettingKey(setting);
  const value = on ? 1 : 0;
  await db
    .insert(creditSettings)
    .values({ key, value, updatedBy: admin.email, updatedAt: new Date() })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value, updatedBy: admin.email, updatedAt: new Date() } });
  await recordAdminAction({
    actorEmail: admin.email,
    action: "first_article.setting_changed",
    targetType: "setting",
    targetId: key,
    summary: `${setting === "auto_free" ? "Start Free automatically" : "Release passing first articles"}: ${before ? "on" : "off"} -> ${on ? "on" : "off"}`,
    detail: { setting, before, after: on },
  });
  revalidatePath("/admin/websites");
  return { ok: true };
}
