"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { visitorKey } from "@/lib/visitor-key";

import { suggestPublication, type SuggestResult } from "./suggest";
import { impactAccess } from "./switch";

/**
 * "Submit for review" on a public report's "Suggest a publication". Anyone
 * may send one while RepGet Impact is open (or an administrator previews it);
 * the checks and limits are lib/impact/suggest.ts's.
 */
export async function suggestPublicationAction(input: { slug: string; url: string; email: string; trap: string; elapsedMs: number }): Promise<SuggestResult> {
  const { open } = await impactAccess();
  if (!open) return { ok: false, code: "closed" };
  const result = await suggestPublication(
    { slug: String(input?.slug ?? ""), url: String(input?.url ?? ""), email: String(input?.email ?? ""), trap: String(input?.trap ?? ""), elapsedMs: Number(input?.elapsedMs) },
    { visitor: visitorKey(await headers()) },
  );
  if (result.ok) revalidatePath("/dashboard/impact", "layout");
  return result;
}
