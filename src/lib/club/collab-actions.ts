"use server";

import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";

import { requestCollaboration, respondCollaboration, reviewCollaboration, withdrawCollaboration, type CollabError } from "./collaborations";
import { COLLAB_PATH } from "./engage-config";
import { actingProfile } from "./ownership";

/**
 * The collaboration flow's calls from the browser (/network/collaborations):
 * each checks the session and acts only for a profile the member may act
 * as (lib/club/collaborations.ts checks the side again); errors are codes
 * the page words in the reader's language (lib/i18n/network-growth.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Fail = { ok: false; error: CollabError | "signin" | "generic" };

async function userId(): Promise<string | null> {
  const session = await getSession();
  return session?.user?.id ?? null;
}

export async function requestCollaborationAction(input: { asProfileId?: string | null; partnerHandle: string; title: string }): Promise<{ ok: true; partnerName: string } | Fail> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const acting = await actingProfile(id, UUID.test(String(input.asProfileId ?? "")) ? String(input.asProfileId) : null);
  if (!acting) return { ok: false, error: "no_profile" };
  try {
    const result = await requestCollaboration({ userId: id, profileId: acting.id, partnerHandle: String(input.partnerHandle ?? ""), title: String(input.title ?? "") });
    if (!result.ok) return result;
    revalidatePath(COLLAB_PATH);
    return { ok: true, partnerName: result.partnerName };
  } catch (error) {
    console.error("[club] collaboration request failed", error);
    return { ok: false, error: "generic" };
  }
}

export async function respondCollaborationAction(collaborationId: string, accept: boolean): Promise<{ ok: true } | Fail> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(collaborationId))) return { ok: false, error: "not_found" };
  const result = await respondCollaboration({ userId: id, id: collaborationId, accept: Boolean(accept) });
  if (result.ok) revalidatePath(COLLAB_PATH);
  return result;
}

export async function withdrawCollaborationAction(collaborationId: string): Promise<{ ok: true } | Fail> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(collaborationId))) return { ok: false, error: "not_found" };
  const result = await withdrawCollaboration({ userId: id, id: collaborationId });
  if (result.ok) revalidatePath(COLLAB_PATH);
  return result;
}

export async function reviewCollaborationAction(collaborationId: string, review: string): Promise<{ ok: true; completed: boolean } | Fail> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(collaborationId))) return { ok: false, error: "not_found" };
  try {
    const result = await reviewCollaboration({ userId: id, id: collaborationId, review: String(review ?? "") });
    if (result.ok) revalidatePath(COLLAB_PATH);
    return result;
  } catch (error) {
    console.error("[club] collaboration review failed", error);
    return { ok: false, error: "generic" };
  }
}
