import { and, asc, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import type { Metadata } from "next";
import { cache } from "react";

import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/workspace/notice";
import { requireWebsitePlan } from "@/lib/billing/require-plan";
import { db } from "@/lib/db";
import { competitors, pipelineEvents } from "@/lib/db/schema";
import { DISMISSED_SOURCE } from "@/lib/geo/competitor-sources";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { PROFILE_OFFERS_COPY } from "@/lib/i18n/dec17-articles-profile";
import { READING_COPY } from "@/lib/i18n/dec17-articles-reading";
import { format } from "@/lib/i18n/format";
import { profileIsGuess } from "@/lib/keywords/fallback-profile";
import { effectiveMarket } from "@/lib/providers/dataforseo-markets";
import { READ_PROBLEMS, type ReadProblem } from "@/lib/websites/crawl";
import { requireOrg, requireWebsitePage } from "@/lib/tenant";

import { googleListingFor, listBusinessFacts } from "@/lib/quality/sheet-store";
import { isQualityV2 } from "@/lib/quality/switch";

import { BusinessFactsSection } from "./business-facts-section";
import { BusinessSettings } from "./business-settings";
import { dashboardLanguageName, languageOptions, marketAliases, marketSuggestions } from "./options";

export const dynamic = "force-dynamic";

/**
 * At most this many competitors are loaded. Analysis adds up to five per run
 * and nothing caps manual adds, so the query needs a bound; one extra row is
 * read to know whether more exist.
 */
const COMPETITOR_LIMIT = 200;

/**
 * Why the last analysis could not read the website, or got no text from it
 * (analyze-website.ts records it); null when it was read.
 */
async function readProblemFor(websiteId: string): Promise<{ failed: boolean; reason: ReadProblem } | null> {
  const [last] = await db
    .select({ code: pipelineEvents.code, detail: pipelineEvents.detail })
    .from(pipelineEvents)
    .where(
      and(
        eq(pipelineEvents.websiteId, websiteId),
        eq(pipelineEvents.stage, "analysis"),
        inArray(pipelineEvents.code, ["homepage_read", "homepage_thin", "site_not_read"]),
      ),
    )
    .orderBy(desc(pipelineEvents.createdAt))
    .limit(1);
  const reason = READ_PROBLEMS.find((known) => known === (last?.detail as { reason?: unknown } | null | undefined)?.reason);
  return last && reason ? { failed: last.code === "site_not_read", reason } : null;
}

/** One read of the reader's language per request, shared by the title and the page. */
const messagesFor = cache((userId: string) => getAppMessages(userId));

export async function generateMetadata(): Promise<Metadata> {
  const { userId } = await requireOrg();
  const { t } = await messagesFor(userId);
  return { title: t.app.profile.pageTitle };
}

export default async function BusinessSettingsPage({ params }: PageProps<"/websites/[websiteId]/profile">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const { site, userId, access } = ctx;
  const { t, locale } = await messagesFor(userId);
  // Paywall. See lib/billing/require-plan.ts. An owner gets requirePlan on
  // the workspace that pays for this site, exactly as before. A guest is
  // judged on this website alone and, if its owner's plan has lapsed, is
  // sent to the dashboard to be told so - never into the owner's checkout.
  await requireWebsitePlan(ctx);
  /*
    Brand voice is not read here - its form lives under Article Settings, and
    fetching it for a page that does not render it is a query per visit for
    nothing. Competitors in the order they were added: suggestions from the
    first analysis, then the customer's own.
  */
  const rows = await db
    .select({ domain: competitors.domain, source: competitors.source })
    .from(competitors)
    // Not the suggestions the customer removed: those stay only as markers (lib/geo/competitor-sources.ts).
    .where(and(eq(competitors.websiteId, site.id), or(isNull(competitors.source), ne(competitors.source, DISMISSED_SOURCE))))
    .orderBy(asc(competitors.createdAt), asc(competitors.domain))
    .limit(COMPETITOR_LIMIT + 1);

  const tp = t.app.profile;

  /*
    Quality v2: the business facts sheet, for a website on the new pipeline
    only. Otherwise nothing is queried and the page is exactly as before.
  */
  const quality = isQualityV2(site);
  const [facts, google] = quality ? await Promise.all([listBusinessFacts(site.id), googleListingFor(site.id)]) : [[], null];

  const [guessed, unread] = await Promise.all([profileIsGuess(site.id), readProblemFor(site.id)]);
  const reading = READING_COPY[locale];
  // Of a page that answered with no text, only while its details are our guess: once checked there is nothing left to do.
  const unreadReason = unread && (unread.failed ? site.status === "failed" : guessed) ? unread.reason : null;

  const languages = languageOptions(locale);
  const markets = marketSuggestions(locale);
  const market = effectiveMarket(site);
  const placeName = (value: string) => markets.find((option) => option.value === value)?.label || value;
  const otherMarket =
    market.substitute && market.country && (market.issue === "pair_unsupported" || market.issue === "country_unlisted")
      ? format(reading.marketBody, {
          language: languages.find((option) => option.value === market.language)?.label ?? market.language ?? "",
          country: placeName(market.country),
          place: placeName(market.substitute.location),
        })
      : null;

  return (
    <>
      <PageHeader title={tp.pageTitle} description={format(tp.pageDescription, { domain: site.domain })} />
      {unreadReason || otherMarket ? (
        <div className="mb-6 space-y-3">
          {unreadReason ? (
            <Notice tone="warning" title={reading.title}>
              {reading.reasons[unreadReason]}
            </Notice>
          ) : null}
          {otherMarket ? <Notice title={reading.marketTitle}>{otherMarket}</Notice> : null}
        </div>
      ) : null}
      <BusinessSettings
        website={{
          id: site.id,
          domain: site.domain,
          brandName: site.brandName,
          industry: site.industry,
          country: site.country,
          language: site.language,
          description: site.description,
          targetAudience: site.targetAudience,
          status: site.status,
        }}
        competitors={rows.slice(0, COMPETITOR_LIMIT)}
        competitorsTruncated={rows.length > COMPETITOR_LIMIT}
        competitorLimit={COMPETITOR_LIMIT}
        // Presentation only: every action still checks requireEditor itself.
        canEdit={access !== "viewer"}
        isOwner={access === "owner"}
        languageOptions={languages}
        marketSuggestions={markets}
        offers={{
          services: Array.isArray(site.services) ? site.services.filter((service): service is string => typeof service === "string") : [],
          guessed,
          t: PROFILE_OFFERS_COPY[locale],
        }}
        marketAliases={access === "viewer" ? {} : marketAliases()}
        dashboardLanguage={dashboardLanguageName(locale)}
        t={tp}
        tw={t.app.workspace}
        after={
          quality ? (
            <BusinessFactsSection websiteId={site.id} facts={facts} google={google} canEdit={access !== "viewer"} t={t.app.quality} />
          ) : null
        }
      />
    </>
  );
}
