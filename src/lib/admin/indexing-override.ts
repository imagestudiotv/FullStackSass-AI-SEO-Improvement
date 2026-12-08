"use server";

import { and, eq, gte } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { articleIndexing, creditSettings, websites } from "@/lib/db/schema";
import { hasIndexOverride, indexOverrideKey } from "@/lib/indexing/free-override";

/** Skipped requests this recent are sent again when the switch goes on (the indexing window, run.ts NEWLY_LIVE_HOURS). */
const REQUEUE_DAYS = 30;

/**
 * "Index with SpeedyIndex" for one website (lib/indexing/free-override.ts):
 * on, its live articles are sent to Google like a paying website's, whatever
 * its plan. Administrators only, recorded in the admin log.
 *
 * Turning it on also sends again what was skipped for having no plan in the
 * last month: those requests ended as "skipped", and each address is
 * requested only once, so without this the articles that made the switch
 * worth turning on would never be sent.
 */
export async function setIndexWithSpeedyIndex(
  websiteId: string,
  on: boolean,
): Promise<{ ok: true; data: { on: boolean; requeued: number } } | { ok: false; error: string }> {
  const admin = await requireAdmin();
  if (typeof on !== "boolean") return { ok: false, error: "Choose on or off." };
  const [site] = await db
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId })
    .from(websites)
    .where(eq(websites.id, websiteId));
  if (!site) return { ok: false, error: "This website no longer exists." };

  const before = await hasIndexOverride(site.id);
  const value = on ? 1 : 0;
  const now = new Date();
  await db
    .insert(creditSettings)
    .values({ key: indexOverrideKey(site.id), value, updatedBy: admin.email, updatedAt: now })
    .onConflictDoUpdate({ target: creditSettings.key, set: { value, updatedBy: admin.email, updatedAt: now } });

  let requeued = 0;
  if (on) {
    const rows = await db
      .update(articleIndexing)
      .set({ status: "queued", error: null, attempts: 0, createdAt: now, updatedAt: now })
      .where(
        and(
          eq(articleIndexing.websiteId, site.id),
          eq(articleIndexing.status, "skipped"),
          gte(articleIndexing.createdAt, new Date(now.getTime() - REQUEUE_DAYS * 24 * 3_600_000)),
        ),
      )
      .returning({ id: articleIndexing.id });
    requeued = rows.length;
  }

  await recordAdminAction({
    actorEmail: admin.email,
    action: "website.speedyindex_override_changed",
    targetType: "website",
    targetId: site.id,
    organizationId: site.organizationId,
    summary: `Index with SpeedyIndex for ${site.domain}: ${before ? "on" : "off"} -> ${on ? "on" : "off"}${requeued ? ` (${requeued} skipped article${requeued === 1 ? "" : "s"} queued again)` : ""}`,
    detail: { before, after: on, requeued },
  });
  revalidatePath("/admin/websites");
  return { ok: true, data: { on, requeued } };
}
