import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { redirect } from "next/navigation";

import { requireSession } from "@/lib/auth-guard";
import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import { isNetworkSource } from "@/lib/auth/new-user";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";
import { WEBSITE_PROJECT_COPY } from "@/lib/i18n/website-projects";
import { getOnboardingState } from "@/lib/onboarding/steps";
import { websiteProjectsHref } from "@/lib/website-projects/shared";
import { requireOrg } from "@/lib/tenant";
import { hasOnlySharedWork } from "@/lib/websites/accessible";
import { WebsiteStep } from "./website-step";

export const metadata = { title: "Add your website" };

export const dynamic = "force-dynamic";

/**
 * Step one: the website.
 *
 * The brief: "We start inserting the website .../onboarding/select-website".
 * Everything after this depends on having crawled something, so this is the
 * only screen in setup that cannot be skipped.
 */
export default async function OnboardingWebsitePage({
  searchParams,
}: PageProps<"/onboarding/website">) {
  const session = await requireSession();
  const { orgId } = await requireOrg();
  const { t, locale } = await getAppMessages(session.user.id);
  const noSite = WEBSITE_PROJECT_COPY[locale];

  const params = await searchParams;
  /**
   * Set when the customer came here to add ANOTHER website, from the
   * dashboard or the switcher, rather than being walked through their first.
   */
  const addingAnother = params.next === "1";
  /**
   * The website typed on the homepage, carried through sign-up (?domain=).
   * Trimmed and capped; it only pre-fills the field, the step validates it.
   */
  const initialUrl = typeof params.domain === "string" ? params.domain.trim().slice(0, 253) : "";
  /** The plan whose button was pressed (lib/plans/features.ts signUpForPlan), for the plan step. */
  const plan = typeof params.plan === "string" ? params.plan : undefined;
  /**
   * From the Network (?source=network: its sign-up, or its gate for a member
   * with no website): the Network funnel's words, and its plan step next
   * (client, 2026-12-08, repget-funnel-business-pro-preview.html).
   */
  const network = isNetworkSource(typeof params.source === "string" ? params.source : null);
  const funnel = network ? networkFunnelCopy(locale) : null;
  /**
   * "Back" from the Network funnel's plan step: the website step again, with
   * the address already added. The same address goes straight back to the
   * plans; another one replaces it (website-step.tsx).
   */
  const changeId = network && typeof params.change === "string" ? params.change : null;
  const [changing] = changeId
    ? await db
        .select({ id: websites.id, domain: websites.domain })
        .from(websites)
        .where(and(eq(websites.id, changeId), eq(websites.organizationId, orgId)))
        .limit(1)
    : [];

  const state = await getOnboardingState(orgId);

  /**
   * NO PLAN GATE HERE — DELIBERATELY.
   *
   * This used to redirect to /onboarding unless a plan was already chosen.
   * That contradicted the checklist, which lists "Add your website" first and
   * "Choose a plan" second: clicking step one bounced you straight back to the
   * list you came from, with nothing on screen explaining why. A customer with
   * no plan could never reach this page at all.
   *
   * The gate was written when a plan carried a website allowance. It no longer
   * does — billing is per website now, so a site is added first and then
   * subscribed, and adding one cannot fail a limit check because there is no
   * limit left to fail. The real gate is that an unsubscribed website cannot
   * generate anything, which checkLimit enforces where the spending happens.
   */

  /**
   * Already has a website: continue that setup rather than offering to add a
   * second — UNLESS adding another is exactly what was asked for.
   *
   * Without the exception this page was unreachable for anyone who already
   * had a site, which is every customer adding their second one. They got
   * bounced to the profile of a site they set up weeks ago.
   */
  if (state.websiteId && !addingAnother && !changing) {
    const query = [plan ? `plan=${encodeURIComponent(plan)}` : "", network ? "source=network" : ""].filter(Boolean).join("&");
    redirect(query ? `/onboarding/plan?${query}` : "/onboarding/plan");
  }

  /**
   * Owns no website, but was invited to one: the dashboard, not this form.
   *
   * Every later step sends a caller without a website back HERE, so this is
   * the one place that has to know about invitees - without it an invited
   * editor was asked to "add your website" for a site they do not have, while
   * the one they were invited to sat unreachable. "Shared" means a
   * website_members row or an invitation waiting for their proven address,
   * which the dashboard lists with an Accept button (hasOnlySharedWork).
   *
   * NOT when ?next=1. That is "Add website" from the switcher or the
   * dashboard: an invitee who wants a site of their own gets the form, and
   * from there the same onboarding and plan as any other customer - only the
   * SHARED site skips setup. An empty websiteId already means this workspace
   * owns nothing (the state above is not narrowed by ?site=), so owners never
   * reach the extra queries.
   */
  if (!state.websiteId && !addingAnother && (await hasOnlySharedWork())) {
    redirect("/dashboard");
  }

  return (
    /*
      No WizardProgress bar and no page heading here: the step component owns
      its own "STEP 01 / 05" marker and headline, which is what the design
      shows. Two progress indicators on one screen is one too many.
    */
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <WebsiteStep
        t={t.app.onboarding}
        initialUrl={changing?.domain ?? initialUrl}
        plan={plan}
        networkNote={funnel?.website.note ?? null}
        replaceSiteId={changing?.id ?? null}
      />
      {/*
        The step is required for anyone with a site to set up, but not everyone
        has one. Below the form at every width, so nobody is held in a form they
        cannot answer.
      */}
      {addingAnother ? null : funnel ? (
        /* The Network: only websites and businesses join, so "no website" leads to having one built. */
        <p className="mt-8 text-center text-sm text-muted-foreground">
          {funnel.website.noSitePrompt}{" "}
          <Link href="/website-creation" className="font-medium text-primary underline underline-offset-2">
            {funnel.website.noSiteCta}
          </Link>
        </p>
      ) : (
        <p className="mt-8 text-center text-sm text-muted-foreground">
          {noSite.onboardingPrompt}{" "}
          <Link href={websiteProjectsHref("new")} className="font-medium text-primary underline underline-offset-2">
            {noSite.onboardingCta}
          </Link>
        </p>
      )}
    </div>
  );
}
