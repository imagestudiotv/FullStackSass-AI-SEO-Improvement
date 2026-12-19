import "server-only";

import { notFound, permanentRedirect } from "next/navigation";

import type { Locale } from "@/lib/i18n/config";
import { impactPath } from "@/lib/impact/links";
import { publicReport } from "@/lib/impact/report";
import { requireImpact } from "@/lib/impact/switch";

/** Sends /network/impact/<project> to the report; a project nobody may see is a 404 here too, not a redirect that shows it exists. */
export async function openImpactReport(locale: Locale, slug: string): Promise<never> {
  await requireImpact();
  const report = await publicReport(slug);
  if (!report) notFound();
  permanentRedirect(impactPath(locale, report.slug));
}
