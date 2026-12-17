"use server";

import { revalidatePath } from "next/cache";

import { recordAdminAction } from "@/lib/admin/audit";
import { requireAdmin } from "@/lib/admin/guard";
import { TOP_POSTS_MAX } from "@/lib/club/config";
import { listTopPosts, saveTopPosts, topPostById, topPostCandidates, type TopPostRow } from "@/lib/club/top-posts";
import type { ActionResult } from "@/lib/websites/actions";

/**
 * Admin -> Growth Club, "Top posts" (18 Dec 2026 ticket): up to ten posts
 * in a chosen order, changed or taken away at any time; each save is
 * audited with the order before and after.
 */

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export async function getTopPostsAdmin(): Promise<{ chosen: TopPostRow[]; candidates: TopPostRow[] }> {
  await requireAdmin();
  const [chosen, candidates] = await Promise.all([listTopPosts(), topPostCandidates()]);
  return { chosen, candidates };
}

/** The post behind a pasted link (or id). */
export async function findTopPost(link: string): Promise<ActionResult<TopPostRow>> {
  await requireAdmin();
  const id = UUID.exec(String(link ?? ""))?.[0]?.toLowerCase();
  const post = id ? await topPostById(id) : null;
  return post ? { ok: true, data: post } : { ok: false, error: "No post that can be shown has this link" };
}

export async function setTopPosts(postIds: string[]): Promise<ActionResult<{ count: number }>> {
  const admin = await requireAdmin();
  const ids = Array.isArray(postIds) ? postIds.map((id) => String(id).toLowerCase()) : [];
  if (ids.some((id) => UUID.exec(id)?.[0] !== id)) return { ok: false, error: "Unknown post" };
  const result = await saveTopPosts(ids, admin.email);
  if (!result.ok) return { ok: false, error: result.error === "too_many" ? `At most ${TOP_POSTS_MAX} posts` : "One of the posts was deleted or hidden. Reload the page." };
  await recordAdminAction({
    actorEmail: admin.email,
    action: "club.top_posts_changed",
    targetType: "club_post",
    targetId: result.after[0] ?? result.before[0] ?? "none",
    summary: result.after.length ? `Top posts of the Network: ${result.after.length}` : "Top posts of the Network taken away",
    detail: { before: result.before, after: result.after },
  });
  revalidatePath("/admin/growth-club");
  revalidatePath("/network", "layout");
  revalidatePath("/network-in-app", "layout");
  return { ok: true, data: { count: result.after.length } };
}
