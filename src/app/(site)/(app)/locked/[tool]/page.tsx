import { ArrowLeft, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ToolClip } from "@/components/locked/tool-clip";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/ui/page-header";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { featuresPageCopy } from "@/lib/i18n/features-page";
import { format } from "@/lib/i18n/format";
import { NETWORK_JOIN_COPY } from "@/lib/i18n/network-join";
import { featureClip } from "@/lib/marketing/product-tools";
import { getOnboardingState } from "@/lib/onboarding/steps";
import { LOCKED_VIEW } from "@/lib/plans/locked-copy";
import { keepsLockedDashboard } from "@/lib/plans/locked-dashboard";
import { isLockedTool, toolHref } from "@/lib/plans/locked-tools";
import { requireOrg, requireWebsitePage } from "@/lib/tenant";
import { listAccessibleWebsites } from "@/lib/websites/accessible";
import { readSelectedWebsite, resolveWebsiteId } from "@/lib/websites/selected";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "RepGet" };

/**
 * A tool the website's plan would open (19 December 2026 ticket): what it
 * does, a recording of it, and one button to the plans. Where the menu and
 * the tool's own page lead while there is no plan (lib/billing/require-plan.ts).
 * With a plan it goes on to the tool itself, so an address kept from before
 * still works. It shows no data of the website.
 */
export default async function LockedToolPage({ params, searchParams }: PageProps<"/locked/[tool]">) {
  const [{ tool }, query] = await Promise.all([params, searchParams]);
  if (!isLockedTool(tool)) notFound();
  const { orgId, userId } = await requireOrg();
  const own = (await listAccessibleWebsites()).filter((site) => site.access === "owner").map((site) => site.id);
  const asked = typeof query.site === "string" && own.includes(query.site) ? query.site : null;
  const websiteId = asked ?? resolveWebsiteId(null, await readSelectedWebsite(), own);
  if (!websiteId) redirect("/dashboard");
  const { site } = await requireWebsitePage(websiteId);
  if ((await getOnboardingState(orgId)).hasPlan || (await getOnboardingState(orgId, websiteId)).hasPlan) redirect(toolHref(tool, websiteId));
  if (!(await keepsLockedDashboard(websiteId))) redirect(`/onboarding/plan?site=${encodeURIComponent(websiteId)}`);

  const { t, locale } = await getAppMessages(userId);
  const copy = NETWORK_JOIN_COPY[locale].locked;
  const features = featuresPageCopy(locale);
  const view = LOCKED_VIEW[tool];
  const words = features.features[view.feature];
  const clip = featureClip(view.feature);

  return (
    <PageShell>
      <div className="grid items-center gap-7 rounded-2xl border bg-card p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-10" data-locked-view={tool}>
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            <Lock className="size-3.5" aria-hidden="true" />
            {copy.badge}
          </p>
          <h1 className="mt-4 text-sm font-semibold text-muted-foreground">{t.app.nav[view.name]}</h1>
          <p className="mt-1 text-2xl leading-tight font-bold tracking-tight text-balance sm:text-3xl">{words.title}</p>
          <p className="mt-3 max-w-prose text-[15px] leading-7 text-pretty text-muted-foreground">{words.body}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild size="lg">
              <Link href={`/onboarding/plan?site=${encodeURIComponent(websiteId)}&plan=grow`}>{copy.cta}</Link>
            </Button>
            <Link href="/earn-credits#points" className="text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
              {copy.points}
            </Link>
          </div>
          <Link href={`/dashboard?site=${encodeURIComponent(site.id)}`} className="mt-7 inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" />
            {copy.back}
          </Link>
        </div>
        <figure className="min-w-0">
          <ToolClip {...clip} label={format(features.clipLabel, { feature: words.title })} className="aspect-video w-full rounded-xl border bg-muted object-cover" />
          <figcaption className="mt-2 text-xs text-muted-foreground">{copy.recorded}</figcaption>
        </figure>
      </div>
    </PageShell>
  );
}
