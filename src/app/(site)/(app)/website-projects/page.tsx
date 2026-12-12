import { Users } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";

import { PageHeader, PageShell } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { Notice } from "@/components/workspace/notice";
import { requireSession } from "@/lib/auth-guard";
import { topUpForReturn } from "@/lib/credits/quote-topup";
import { walletOf } from "@/lib/credits/spend";
import { db } from "@/lib/db";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { format } from "@/lib/i18n/format";
import { creditsIn, QUOTE_CREDITS_COPY } from "@/lib/i18n/quote-credits";
import { WEBSITE_PROJECT_WORKSPACE_COPY } from "@/lib/i18n/website-project-workspace";
import { WORKSPACE_UI_COPY } from "@/lib/i18n/website-workspace-ui";
import { WEBSITE_CREATION_COPY } from "@/lib/marketing/website-creation/copy";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { requireOrg } from "@/lib/tenant";
import { improvementsInApp } from "@/lib/opportunities/nav";
import { IMPROVEMENTS_PATH } from "@/lib/opportunities/shared";
import { hasOnlySharedWork } from "@/lib/websites/accessible";
import { hasWebsiteDraft } from "@/lib/website-projects/draft-actions";
import { getClientProject, listClientProjects } from "@/lib/website-projects/service";

import { WorkspaceApp } from "./workspace-app";

const messagesFor = cache((userId: string) => getAppMessages(userId));

export async function generateMetadata(): Promise<Metadata> {
  const session = await requireSession();
  const { locale } = await messagesFor(session.user.id);
  return { title: WORKSPACE_UI_COPY[locale].crumb };
}

// Messages, stages and the balance change from elsewhere; never serve a cached view.
export const dynamic = "force-dynamic";

/**
 * The customer's website project workspace (Dec 8 ticket; replaced the
 * request form and list that lived here). Emails and notices link to
 * ?project=<id> (lib/website-projects/shared.ts projectWorkspaceHref).
 *
 * DELIBERATELY FREE OF requirePlan, like Billing: the person it exists for
 * may have no website and no plan. ?type= (the sidebar's add-ons, old links)
 * goes to the public page that starts that kind of project, or opens the
 * redesign request here. A draft saved by the public funnel before sign-up
 * is turned into a project on the first visit (draft-actions.ts).
 */
export default async function WebsiteProjectsPage({ searchParams }: PageProps<"/website-projects">) {
  const session = await requireSession();
  const { orgId } = await requireOrg();
  const { locale, t } = await messagesFor(session.user.id);
  const ui = WORKSPACE_UI_COPY[locale];

  // Someone here only for another workspace's website has no projects of their own.
  if (await hasOnlySharedWork()) {
    return (
      <PageShell>
        <PageHeader title={ui.crumb} />
        <EmptyState icon={Users} title={t.app.billing.guestTitle} description={t.app.credits.guestOnly} className="bg-card" />
      </PageShell>
    );
  }

  const { project: wanted, type, topup } = await searchParams;
  const [projects, wallet, draftPending, inApp] = await Promise.all([
    listClientProjects(orgId),
    walletOf(db, orgId),
    hasWebsiteDraft(),
    improvementsInApp().catch(() => false),
  ]);
  // Improvements stay in the app while Admin -> Website opportunities is on (Daniel, 12 Dec: signed-in customers never leave the dashboard).
  const improvementsHref = inApp ? IMPROVEMENTS_PATH : "/website-improvements#website-type";
  // Nothing here yet: a new website or an improvement starts on its public page (the funnel works signed in too).
  if (projects.length === 0 && !draftPending) {
    if (type === "new") redirect("/website-creation#website-type");
    if (type === "improvements") redirect(improvementsHref);
  }
  // Back from buying a quote's missing credits: that top-up, in this workspace only.
  const returned = typeof topup === "string" ? await topUpForReturn(orgId, topup) : null;
  const chosenId =
    (typeof wanted === "string" && projects.some((p) => p.id === wanted) ? wanted : null) ??
    (returned?.websiteProjectId && projects.some((p) => p.id === returned.websiteProjectId) ? returned.websiteProjectId : null) ??
    projects[0]?.id ??
    null;
  const project = chosenId ? await getClientProject(orgId, chosenId) : null;

  const g1 = WEBSITE_PROJECT_WORKSPACE_COPY[locale];
  const quote = QUOTE_CREDITS_COPY[locale];
  const creation = WEBSITE_CREATION_COPY[locale];
  const improvements = WEBSITE_IMPROVEMENTS_COPY[locale];

  const notice = returned ? (
    returned.status === "paid" ? (
      <Notice tone="success" role="status" title={format(quote.returned.paidTitle, { credits: creditsIn(quote, returned.credits, locale) })}>
        {quote.returned.paidBody}
      </Notice>
    ) : returned.status === "failed" ? (
      <Notice tone="warning" role="alert" title={quote.returned.failedTitle}>
        {quote.returned.failedBody}
      </Notice>
    ) : (
      <Notice tone="info" role="status" title={quote.returned.pendingTitle}>
        {quote.returned.pendingBody}
      </Notice>
    )
  ) : null;

  return (
    <WorkspaceApp
      key={project?.id ?? "none"}
      locale={locale}
      ui={ui}
      names={{ teamName: g1.teamName, stages: g1.stages, statuses: g1.statuses, siteTypes: g1.siteTypes, errors: g1.errors }}
      account={{ name: session.user.name ?? "", email: session.user.email }}
      concept={{
        creation: { concept: creation.concept, types: creation.types },
        improvements: { plan: improvements.plan, focus: improvements.focus, build: improvements.build },
      }}
      projects={projects}
      project={project}
      available={wallet.available}
      draftPending={draftPending}
      openNew={type === "redesign" ? "redesign" : type === "new" || type === "improvements" ? "choose" : null}
      notice={notice}
      links={{ creation: "/website-creation#website-type", improvements: improvementsHref, pricing: "/pricing" }}
    />
  );
}
