"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { listNewestCollections, listReportedCollections, setCollectionRemoved } from "@/lib/club/collections";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { db } from "@/lib/db";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club: members' business collections (Business Discovery).
 * One stays live until an administrator removes it; it can be restored.
 * Audited like post removals.
 */

export async function getCollectionsAdmin() {
  await requireAdmin();
  try {
    const [reported, newest] = await Promise.all([listReportedCollections(), listNewestCollections()]);
    return { reported, newest };
  } catch (error) {
    // Before migration 0125 is applied.
    if (isMissingClubSchema(error)) return { reported: [], newest: [] };
    throw error;
  }
}

export async function setClubCollectionRemoved(collectionId: string, removed: boolean): Promise<ActionResult<{ removed: boolean }>> {
  const admin = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(String(collectionId))) return { ok: false, error: "Unknown collection" };
  const done = await db.transaction(async (tx) => {
    const changed = await setCollectionRemoved(collectionId, removed === true, admin.email, tx);
    if (!changed) return false;
    await recordAdminAction(
      {
        actorEmail: admin.email,
        action: removed ? "club.collection_removed" : "club.collection_restored",
        targetType: "club_collection",
        targetId: collectionId,
        summary: removed ? "Removed a Network collection" : "Restored a Network collection",
        detail: { collectionId },
      },
      tx,
    );
    return true;
  });
  if (!done) return { ok: false, error: "Unknown collection" };
  revalidatePath("/admin/growth-club");
  return { ok: true, data: { removed: removed === true } };
}
