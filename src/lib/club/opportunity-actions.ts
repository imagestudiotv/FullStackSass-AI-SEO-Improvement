"use server";

import { revalidatePath } from "next/cache";

import { getSession } from "@/lib/auth-guard";

import { onMessageSent } from "./engage-hooks";
import type { Quota } from "./messages";
import { respondToOpportunity, setOpportunityStatus, type RespondError } from "./opportunities";
import { actingProfile } from "./ownership";

/**
 * Business Opportunities from the browser: answer one, close or reopen
 * one's own. Like the Network's other actions, each checks the session and
 * acts only as a profile the member may act as; errors are codes the page
 * words (lib/i18n/dec17-network-opportunities.ts).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Fail<E extends string> = { ok: false; error: E | "signin" };

async function userId(): Promise<string | null> {
  return (await getSession())?.user?.id ?? null;
}

export async function respondToOpportunityAction(input: { postId: string; body: string }): Promise<{ ok: true; quota: Quota } | (Fail<RespondError> & { quota?: Quota })> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  const postId = String(input?.postId ?? "");
  if (!UUID.test(postId)) return { ok: false, error: "not_found" };
  const acting = await actingProfile(id, null);
  if (!acting) return { ok: false, error: "no_profile" };
  const result = await respondToOpportunity({ userId: id, fromProfileId: acting.id, postId, body: String(input.body ?? "") });
  if (!result.ok) return result;
  try {
    await onMessageSent({ fromProfileId: acting.id, toProfileId: result.toProfileId });
  } catch (error) {
    console.error("[club] engagement after an answer to an opportunity not recorded", error);
  }
  revalidatePath("/network/messages");
  return { ok: true, quota: result.quota };
}

export async function setOpportunityStatusAction(postId: string, status: "open" | "closed"): Promise<{ ok: true } | Fail<"not_found">> {
  const id = await userId();
  if (!id) return { ok: false, error: "signin" };
  if (!UUID.test(String(postId)) || (status !== "open" && status !== "closed")) return { ok: false, error: "not_found" };
  if (!(await setOpportunityStatus({ userId: id, postId, status }))) return { ok: false, error: "not_found" };
  revalidatePath("/network", "layout");
  return { ok: true };
}
