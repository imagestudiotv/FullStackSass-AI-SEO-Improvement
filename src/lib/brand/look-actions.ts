"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/websites/actions";
import { requireEditor } from "@/lib/websites/require-editor";

import { readSiteLookNow } from "./site-look-store";
import type { SiteLook } from "./site-look";

export type ReadColoursResult = { look: SiteLook | null; status: "found" | "nothing" | "failed" | "wait" };

/**
 * "Read colours from my website" in Article settings: reads the website now
 * (site-look-store.ts, at most once a minute). Changes no setting and no
 * article: the next article's banners use what was found, unless the customer
 * chose a colour. No model call, so it uses nothing of the plan.
 */
export async function readWebsiteColours(websiteId: string): Promise<ActionResult<ReadColoursResult>> {
  const guard = await requireEditor(websiteId);
  if (!guard.ok) return { ok: false, error: guard.error };
  const { site } = guard.context;
  try {
    const { look, status } = await readSiteLookNow({ id: site.id, url: site.url, domain: site.domain, brandName: site.brandName });
    revalidatePath(`/websites/${site.id}/publishing`);
    return { ok: true, data: { look, status } };
  } catch {
    return { ok: true, data: { look: null, status: "failed" } };
  }
}
