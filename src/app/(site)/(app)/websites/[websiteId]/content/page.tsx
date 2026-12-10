import { FreePlanNotice } from "@/components/free-plan/free-plan-notice";
import { PageHeader } from "@/components/ui/page-header";
import { freePublishHold } from "@/lib/plans/free-publish-hold";
import { requireWebsitePage } from "@/lib/tenant";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { listArticles } from "@/lib/articles/actions";
import { articleTitleText } from "@/lib/i18n/article-delivery";
import { listCalendar, listKeywords } from "@/lib/keywords/actions";
import { articlesToPlan } from "@/lib/keywords/replan";
import { researchInFlight } from "@/lib/keywords/research-state";
import { ResearchTabs } from "../research-tabs";
import { requireWebsitePlan } from "@/lib/billing/require-plan";
import { ResearchStatus } from "@/components/articles/research-status";
import { researchMode } from "@/lib/articles/research-types";
import { keywordExamples } from "@/lib/keywords/placeholder";
import { loadPublishingQueue } from "@/lib/articles/publishing-queue";
import { emptyCounts, type PublishingQueue } from "@/lib/articles/publishing-queue-state";
import { parseArticleFilter, parseResearchTab } from "@/lib/articles/publishing-filters";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";

export const metadata = { title: "Planned articles" };

export const dynamic = "force-dynamic";

/**
 * The publishing queue, or an empty one if it cannot be read: the plan, the
 * articles and every action still work without the banner's numbers (the
 * calendar then reads each article's state from its own status).
 */
async function queueOrEmpty(websiteId: string): Promise<Pick<PublishingQueue, "counts" | "byArticle">> {
  try {
    const { counts, byArticle } = await loadPublishingQueue(websiteId);
    return { counts, byArticle };
  } catch (error) {
    console.error("[publishing-queue] Planned Articles read failed", { websiteId, error });
    return { counts: emptyCounts(), byArticle: {} };
  }
}

export default async function WebsiteContentPage({
  params,
  searchParams,
}: PageProps<"/websites/[websiteId]/content">) {
  const { websiteId } = await params;
  /*
    ?tab=articles&filter=ready opens the Articles tab on the ready ones (the
    dashboard's publishing card links here). A filter alone opens Articles.
  */
  const query = (await searchParams) ?? {};
  const initialFilter = parseArticleFilter(query.filter) ?? undefined;
  const initialTab = parseResearchTab(query.tab) ?? (initialFilter ? "articles" : undefined);
  const ctx = await requireWebsitePage(websiteId);
  const { site, userId } = ctx;
  const { t, locale } = await getAppMessages(userId);

  // Paywall. See lib/billing/require-plan.ts. An owner gets requirePlan on
  // the workspace that pays for this site, exactly as before. A guest is
  // judged on this website alone and, if its owner's plan has lapsed, is
  // sent to the dashboard to be told so - never into the owner's checkout.
  await requireWebsitePlan(ctx);
  const [keywords, calendar, articles, allowance, queue, hold] = await Promise.all([
    listKeywords(site.id),
    listCalendar(site.id),
    listArticles(site.id),
    articlesToPlan(site.id),
    // Authorised above (requireWebsitePage): the queue takes the id as given.
    queueOrEmpty(site.id),
    // Free with its written articles waiting to be published: why nothing new is written (lib/plans/free-publish-hold.ts).
    freePublishHold(site.id),
  ]);

  return (
    <>
      {/* The page's heading first, then the research notice (outside review, 2026-11-27: it opened on the banner, with no heading). */}
      <PageHeader title={t.app.nav.plannedArticles} />
      <ResearchStatus mode={researchMode(site.id)} locale={locale} />
      {hold.held ? <FreePlanNotice locale={locale} reason="publishFirst" websiteId={site.id} source="content:publish-first" className="mb-4" /> : null}
      <ResearchTabs
        // A new ?tab / ?filter (a link from the dashboard while already here) opens on it.
        key={`${initialTab ?? ""}:${initialFilter ?? ""}`}
        websiteId={site.id}
        queue={queue}
        pc={PUBLISHING_CENTER[locale]}
        initialTab={initialTab}
        initialFilter={initialFilter}
        keywords={keywords}
        calendar={calendar}
        articles={articles.map((article) => ({ ...article, title: articleTitleText(article.title, locale) }))}
        researching={researchInFlight(site)}
        monthUsedUp={allowance.usedUp}
        keywordExamples={keywordExamples(site)}
        t={t.app.research}
        tCalendar={t.app.calendar}
        tCommon={t.app.common}
        tStatus={t.app.status}
        locale={locale}
      />
    </>
  );
}
