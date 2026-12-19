import type { Metadata } from "next";

import { isAiConfigured } from "@/lib/ai/client";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { requireWebsitePlan } from "@/lib/billing/require-plan";
import { getGeoOverview } from "@/lib/geo/actions";
import { maxPromptsFor } from "@/lib/geo/allowance";
import { weeklyChecks } from "@/lib/geo/check-limits";
import { engineName, enginesInUse, runsPerQuestion } from "@/lib/geo/engines";
import { marketOf, questionsToRewrite } from "@/lib/geo/market";
import { nextCheckAt } from "@/lib/geo/next-check";
import type { GeoMethod } from "@/lib/geo/shared";
import { StarterNotice } from "@/components/starter-plan/starter-notice";
import { STARTER_COPY } from "@/lib/i18n/starter-plan";
import { isStarterWebsite } from "@/lib/usage";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { requireWebsitePage } from "@/lib/tenant";

import { GeoPanel } from "../geo-panel";
import { loadVisibilityDetails } from "./details";
import { localiseGeoError, parseFilter } from "./visibility-state";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/websites/[websiteId]/ai-visibility">): Promise<Metadata> {
  const { websiteId } = await params;
  // requireWebsite is request-cached, so this is the page's own guard, not a second one.
  const { userId } = await requireWebsitePage(websiteId);
  const { t } = await getAppMessages(userId);
  return { title: t.app.geo.aiVisibility };
}

export default async function WebsiteAiVisibilityPage({
  params,
  searchParams,
}: PageProps<"/websites/[websiteId]/ai-visibility">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const { site, userId, access } = ctx;
  // Paywall. See lib/billing/require-plan.ts. An owner gets requirePlan on
  // the workspace that pays for this site, exactly as before. A guest is
  // judged on this website alone and, if its owner's plan has lapsed, is
  // sent to the dashboard to be told so - never into the owner's checkout.
  await requireWebsitePlan(ctx);

  const canEdit = access !== "viewer";

  /*
    Everything here only READS. The extra reads are bounded (details.ts) and
    run side by side; none of them starts a check or a suggestion.

    Entitlement is asked per WEBSITE, as the actions ask it: an owner can open
    an unpaid second site because the workspace gate passed, and Check now /
    Suggest would then be refused - so the page says why up front instead.
  */
  const [overview, details, allowance, entitlement, nextCheck, { t, locale }, query] = await Promise.all([
    getGeoOverview(site.id),
    loadVisibilityDetails(site.id),
    maxPromptsFor(site.id),
    // The Free plan takes its monthly snapshot here too (lib/geo/actions.ts runGeoCheck).
    canEdit ? isEntitledToSpend(site.id, { free: true }) : Promise.resolve(null),
    // When the checks this website may have are used: the same counts runGeoCheck refuses on.
    canEdit ? nextCheckAt(site.id) : Promise.resolve(null),
    getAppMessages(userId),
    searchParams,
  ]);

  // Starter: one check a month, the Monday run included (lib/geo/check-limits.ts starterCheckRule).
  const starter = await isStarterWebsite(site.id);

  const blockedReason = !canEdit
    ? null
    : !isAiConfigured()
      ? t.app.geo.errAiUnavailable
      : entitlement && !entitlement.ok
        ? localiseGeoError(entitlement.error, t.app.geo, t.app.workspace, locale)
        : null;

  /*
    How this deployment checks, from the settings the job reads - stated on
    the page so the score is never a number without its method (review of
    2026-11-27: "method undisclosed").
  */
  const market = marketOf(site);
  /*
    The assistants as the latest check really asked them, from its stored
    answers: a provider that refused web search was asked without it, and
    the page says so rather than "web search on" (review of 2026-11-28).
    Before the first check, the assistants and models this deployment will
    ask, with nothing said about web search: no answer says yet whether a
    provider allowed it.
  */
  const lastCheck = overview.lastCheck ?? [];
  const method: GeoMethod = {
    engines:
      lastCheck.length > 0
        ? lastCheck.map((e) => ({ name: engineName(e.engine), model: e.models.join(", "), webSearch: e.webSearch }))
        : enginesInUse().map(({ name, model }) => ({ name, model, webSearch: "unknown" as const })),
    runs: runsPerQuestion(),
    language: market.language,
    region: market.region,
    weeklyChecks: weeklyChecks(),
    ...(starter ? { schedule: STARTER_COPY[locale].visibilitySchedule } : {}),
  };

  const panel = (
    <GeoPanel
      websiteId={site.id}
      overview={overview}
      details={details}
      allowance={allowance}
      canEdit={canEdit}
      blockedReason={blockedReason}
      nextCheckAt={blockedReason ? null : nextCheck}
      initialFilter={parseFilter(query.show)}
      locale={locale}
      method={method}
      rewrite={questionsToRewrite(overview.prompts, site.language)}
      t={starter ? { ...t.app.geo, nextUpToDate: STARTER_COPY[locale].visibilityUpToDate } : t.app.geo}
      tCommon={t.app.common}
      tw={t.app.workspace}
    />
  );
  if (!starter) return panel;
  return (
    <>
      <StarterNotice locale={locale} reason="visibility" websiteId={site.id} className="mb-4" />
      {panel}
    </>
  );
}
