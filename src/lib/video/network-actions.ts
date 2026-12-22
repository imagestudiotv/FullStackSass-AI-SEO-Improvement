"use server";

import { revalidatePath } from "next/cache";

import { requireWebsite } from "@/lib/tenant";
import { requireEditor } from "@/lib/websites/require-editor";

import { networkShareState, shareIdeaToNetwork, type NetworkShareError, type NetworkShareState } from "./network-share";
import { videoAccess } from "./settings";

/**
 * Review & publish -> RepGet Network (lib/video/network-share.ts): what the
 * window shows for a video, and the one click that posts it on the website's
 * Network profile.
 */

export type NetworkActionResult<T> = { ok: true; data: T } | { ok: false; error: NetworkShareError | "view_only" | "no_plan" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function videoNetworkState(websiteId: string, ideaId: string): Promise<NetworkActionResult<NetworkShareState>> {
  await requireWebsite(websiteId);
  if (!UUID.test(String(ideaId))) return { ok: false, error: "not_found" };
  return { ok: true, data: await networkShareState(websiteId, ideaId) };
}

export async function shareVideoToNetwork(websiteId: string, ideaId: string): Promise<NetworkActionResult<{ postId: string; trimmed: number }>> {
  const editor = await requireEditor(websiteId);
  if (!editor.ok) return { ok: false, error: "view_only" };
  if ((await videoAccess(websiteId)) === "none") return { ok: false, error: "no_plan" };
  if (!UUID.test(String(ideaId))) return { ok: false, error: "not_found" };
  const result = await shareIdeaToNetwork({ websiteId, ideaId, userId: editor.context.userId });
  if (result.ok) revalidatePath(`/websites/${websiteId}/videos`);
  return result.ok ? { ok: true, data: { postId: result.postId, trimmed: result.trimmed } } : result;
}
