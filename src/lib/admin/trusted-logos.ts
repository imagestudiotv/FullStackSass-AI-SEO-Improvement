"use server";

import { inArray, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { clubProfiles, creditSettings } from "@/lib/db/schema";
import { LOCALES, localePath } from "@/lib/i18n/config";
import {
  countNetworkBusinesses,
  isProfileId,
  readPickedIds,
  searchShowableLogos,
  showableLogos,
  TRUSTED_LOGO_PREFIX,
  trustedLogoKey,
} from "@/lib/marketing/trusted-businesses";
import { TRUSTED_LOGOS_MAX, type TrustedLogo } from "@/lib/marketing/trusted-rules";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Trusted logos: which Network businesses the homepage shows under
 * its hero, and in which order (client, 2026-12-19). Where they are kept and
 * what may be shown: lib/marketing/trusted-businesses.ts. Admin access is
 * checked on the server in each of these, and a save is in the audit log.
 */

/** A pick: `shown` is false while its profile is hidden, removed, not listed or without a logo. */
export type PickedLogo = TrustedLogo & { shown: boolean };

const SEARCH_LIMIT = 30;

async function picked(): Promise<PickedLogo[]> {
  const ids = await readPickedIds();
  if (ids.length === 0) return [];
  const shown = new Map((await showableLogos(ids)).map((logo) => [logo.id, logo]));
  const rest = ids.filter((id) => !shown.has(id));
  const hidden = rest.length
    ? await db.select({ id: clubProfiles.id, handle: clubProfiles.handle, name: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl }).from(clubProfiles).where(inArray(clubProfiles.id, rest))
    : [];
  const hiddenById = new Map(hidden.map((row) => [row.id, row]));
  // A deleted profile is in neither: its row is dropped at the next save.
  return ids.flatMap((id): PickedLogo[] => {
    const logo = shown.get(id);
    if (logo) return [{ ...logo, shown: true }];
    const row = hiddenById.get(id);
    return row ? [{ ...row, logoUrl: row.logoUrl ?? "", shown: false }] : [];
  });
}

export async function getTrustedLogosAdmin(): Promise<{ picked: PickedLogo[]; candidates: TrustedLogo[]; count: number }> {
  await requireAdmin();
  const [list, candidates, count] = await Promise.all([picked(), searchShowableLogos("", SEARCH_LIMIT), countNetworkBusinesses()]);
  return { picked: list, candidates, count };
}

/** Businesses that may be picked (visible, listed, with a logo, not RepGet's own), matching the search. */
export async function searchTrustedLogos(query: string): Promise<TrustedLogo[]> {
  await requireAdmin();
  return searchShowableLogos(String(query ?? "").slice(0, 80), SEARCH_LIMIT);
}

/** Saves the picks in the order given. The homepage is rebuilt in every language at once. */
export async function saveTrustedLogos(profileIds: string[]): Promise<ActionResult<{ picked: PickedLogo[] }>> {
  const admin = await requireAdmin();
  if (!Array.isArray(profileIds) || !profileIds.every(isProfileId)) return { ok: false, error: "Unknown business" };
  const ids = [...new Set(profileIds.map((id) => id.toLowerCase()))];
  if (ids.length > TRUSTED_LOGOS_MAX) return { ok: false, error: `Choose at most ${TRUSTED_LOGOS_MAX} businesses` };

  const result = await db.transaction(async (tx) => {
    const before = await readPickedIds(tx);
    const showable = new Map((await showableLogos(ids, tx)).map((logo) => [logo.id, logo]));
    // One picked earlier and hidden since may keep its place; a new one must be visible and have a logo.
    const refused = ids.find((id) => !showable.has(id) && !before.includes(id));
    if (refused) return { ok: false as const, error: "A business you chose is no longer visible on the Network, or has no logo. Remove it and save again." };

    await tx.delete(creditSettings).where(like(creditSettings.key, `${TRUSTED_LOGO_PREFIX.replace("_", "\\_")}%`));
    if (ids.length > 0) {
      const now = new Date();
      await tx
        .insert(creditSettings)
        .values(ids.map((id, index) => ({ key: trustedLogoKey(id), value: index + 1, updatedBy: admin.email, updatedAt: now })));
    }
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: "site.trusted_logos_saved",
        targetType: "setting",
        targetId: "home_trusted",
        summary: `Homepage logos: ${ids.length} ${ids.length === 1 ? "business" : "businesses"}`,
        detail: { before, after: ids },
      },
      tx,
    );
    return { ok: true as const };
  });
  if (!result.ok) return result;

  revalidatePath("/admin/trusted-logos");
  for (const locale of LOCALES) revalidatePath(localePath(locale, "/"));
  return { ok: true, data: { picked: await picked() } };
}
