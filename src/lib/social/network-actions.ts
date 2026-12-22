"use server";

import { revalidatePath } from "next/cache";

import { requireWebsite } from "@/lib/tenant";
import type { NetworkActionResult } from "@/lib/video/network-actions";
import { networkShareState, shareSuggestionToNetwork, SOCIAL_SOURCE, type NetworkShareState } from "@/lib/video/network-share";
import { requireEditor } from "@/lib/websites/require-editor";

import { socialAccess } from "./accounts";

/**
 * Social -> the review drawer -> RepGet Network (lib/video/network-share.ts):
 * what the drawer shows for an own post, and the one click that posts it on
 * the website's Network profile. The Network is RepGet's own, so it is not
 * one of the plan's platforms: any plan with Social may post there.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function socialNetworkState(websiteId: string, suggestionId: string): Promise<NetworkActionResult<NetworkShareState>> {
  await requireWebsite(websiteId);
  if (!UUID.test(String(suggestionId))) return { ok: false, error: "not_found" };
  return { ok: true, data: await networkShareState(websiteId, suggestionId, SOCIAL_SOURCE) };
}

export async function shareSocialToNetwork(websiteId: string, suggestionId: string, body?: string): Promise<NetworkActionResult<{ postId: string; trimmed: number }>> {
  const editor = await requireEditor(websiteId);
  if (!editor.ok) return { ok: false, error: "view_only" };
  if ((await socialAccess(websiteId)).level === "none") return { ok: false, error: "no_plan" };
  if (!UUID.test(String(suggestionId))) return { ok: false, error: "not_found" };
  const result = await shareSuggestionToNetwork({ websiteId, suggestionId, userId: editor.context.userId, body: typeof body === "string" ? body : undefined });
  if (result.ok) revalidatePath(`/websites/${websiteId}/social`);
  return result.ok ? { ok: true, data: { postId: result.postId, trimmed: result.trimmed } } : result;
}
