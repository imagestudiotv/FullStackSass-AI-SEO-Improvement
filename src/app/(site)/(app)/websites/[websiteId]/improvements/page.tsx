import type { Metadata } from "next";

import { getAppMessages } from "@/lib/i18n/app-locale";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { improvementProofCopy } from "@/lib/i18n/improvement-proof";
import { renderStandalone } from "@/lib/opportunities/run";
import { listForWebsite, localizeOpportunities, opportunityById } from "@/lib/opportunities/service";
import { hasPreview } from "@/lib/opportunities/shared";
import { requireWebsitePage } from "@/lib/tenant";

import { ImprovementsApp } from "./improvements-app";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/websites/[websiteId]/improvements">): Promise<Metadata> {
  const { websiteId } = await params;
  const { userId } = await requireWebsitePage(websiteId);
  const { locale } = await getAppMessages(userId);
  return { title: improvementsCopy(locale).page.title };
}

/**
 * Website improvements, inside the app (12 Dec ticket): where the dashboard
 * card, the bell, the email and the sidebar's "Website improvements" lead.
 * ?o=<id> opens one improvement; otherwise the biggest. All of them are listed. DELIBERATELY FREE OF
 * requirePlan, like the website projects: a Free website sees its one
 * improvement too. The offer is the owner's: an invited editor or viewer
 * sees a note, not the list.
 */
export default async function WebsiteImprovementsPage({ params, searchParams }: PageProps<"/websites/[websiteId]/improvements">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const [{ locale }, query] = await Promise.all([getAppMessages(ctx.userId), searchParams]);
  const copy = improvementsCopy(locale);
  // The offer is the owner's (lib/opportunities/service.ts): an invited editor or viewer sees none, only a note.
  const owner = ctx.access === "owner";
  const { open, requested } = owner ? await listForWebsite(ctx.site.id, ctx.ownerOrgId) : { open: [], requested: [] };
  const all = [...open, ...requested];
  const wanted = typeof query.o === "string" ? query.o : null;
  const picked = all.find((item) => item.id === wanted) ?? open[0] ?? requested[0] ?? null;
  // The chosen one first: the translation's limit per view goes to what is read first.
  const shown = picked ? [picked, ...all.filter((item) => item.id !== picked.id)] : [];
  // In the dashboard's language (15 Dec): the words were written in the language of the day of the scan.
  // Only the owner's own, listed above, are translated; any problem keeps the original words.
  const words = owner ? await localizeOpportunities(ctx.ownerOrgId, shown, locale) : shown;
  const selected = words[0] ?? null;
  // Listed in their own order: the biggest first, the requested ones last.
  const found = all.map((item) => words.find((view) => view.id === item.id) ?? item);

  // No picture of the new section (the capture failed, or only the first few get one): the section on its own, in a sandboxed frame.
  let previewHtml: string | null = null;
  if (selected && !selected.preview && hasPreview(selected.kind)) {
    const row = await opportunityById(selected.id);
    previewHtml = row ? renderStandalone(row.previewSpec, isLocale(row.locale) ? row.locale : DEFAULT_LOCALE) : null;
  }

  return (
    <ImprovementsApp
      websiteId={ctx.site.id}
      domain={ctx.site.domain}
      locale={locale}
      copy={copy}
      proofCopy={improvementProofCopy(locale)}
      selected={selected}
      previewHtml={previewHtml}
      found={found}
      canAct={owner}
    />
  );
}
