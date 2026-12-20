import { FreePlanNotice } from "@/components/free-plan/free-plan-notice";
import { PageHeader } from "@/components/ui/page-header";
import { freePublishHold } from "@/lib/plans/free-publish-hold";
import { requireWebsitePage } from "@/lib/tenant";
import { StarterNotice } from "@/components/starter-plan/starter-notice";
import { isStarterWebsite } from "@/lib/usage";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { listArticles } from "@/lib/articles/actions";
import { articleTitleText } from "@/lib/i18n/article-delivery";
import { listCalendar, listKeywords } from "@/lib/keywords/actions";
import { articlesToPlan } from "@/lib/keywords/replan";
import { researchInFlight } from "@/lib/keywords/research-state";
import { ResearchTabs } from "../research-tabs";
import { flowCalendar } from "./planned-articles-model";
import { requireWebsitePlan } from "@/lib/billing/require-plan";
import { ResearchStatus } from "@/components/articles/research-status";
import { researchMode } from "@/lib/articles/research-types";
import { keywordExamples } from "@/lib/keywords/placeholder";
import { loadPublishingQueue } from "@/lib/articles/publishing-queue";
import { emptyCounts, type PublishingQueue } from "@/lib/articles/publishing-queue-state";
import { parseArticleFilter, parseResearchTab } from "@/lib/articles/publishing-filters";
import { PUBLISHING_CENTER } from "@/lib/i18n/publishing-center";
import { DEC12_S2_COPY } from "@/lib/i18n/dec12-s2";
import { DEC16_FREE_FLOW } from "@/lib/i18n/dec16-free-flow";
import { FREE_FLOW_MAX_ARTICLES, isFlowHold, lockedSince } from "@/lib/plans/free-flow";
import { freeFlowEnabled, readFreeFlow } from "@/lib/plans/free-flow-server";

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

/**
 * The Planned Articles page of 12 Dec 2026 while the "Free 3-article flow"
 * switch is on (Admin -> Free plan), for every plan; free: a Free website's
 * slots and why nothing new is written now. Null, the page as before, while
 * the switch is off or cannot be read.
 */
async function plannedArticlesV3(websiteId: string) {
  try {
    if (!(await freeFlowEnabled())) return null;
    const flow = await readFreeFlow(websiteId);
    if (!flow) return { free: null, plan: null };
    const { state } = flow;
    const kind = state.kind;
    // Nothing waits on the customer, but one is with the RepGet team: the header says the team prepares it.
    const nothingWaiting = state.kind === "waiting" ? !state.article : state.kind === "used_up" ? !state.waiting : false;
    const team = nothingWaiting && flow.articles.some((article) => article.held && !article.live);
    const hold = isFlowHold(kind) ? kind : null;
    // Each written topic's day: the day its article was written (flowCalendar).
    const writtenOn: Record<string, Date> = {};
    for (const article of flow.articles) if (article.calendarItemId) writtenOn[article.calendarItemId] = article.createdAt;
    return {
      free: { written: state.written, hold, slots: FREE_FLOW_MAX_ARTICLES, team },
      plan: { written: state.written, hold, since: lockedSince(state, flow.articles, flow.startedAt), writtenOn },
    };
  } catch (error) {
    console.error("[free-flow] Planned Articles read failed", { websiteId, error });
    return null;
  }
}

export default async function WebsiteContentPage({
  params,
  searchParams,
}: PageProps<"/websites/[websiteId]/content">) {
  const { websiteId } = await params;
  /*
    ?tab=articles&filter=ready opens the Articles tab on the ready ones (the
    dashboard's publishing card and the lifecycle email link here). A filter
    alone opens Articles. On the 12 Dec page (v3) the tabs are List view's
    sections: ?tab=articles / ?tab=keywords open List view on that section.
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
  const [keywords, calendar, articles, allowance, queue, hold, flowPage] = await Promise.all([
    listKeywords(site.id),
    listCalendar(site.id),
    listArticles(site.id),
    articlesToPlan(site.id),
    // Authorised above (requireWebsitePage): the queue takes the id as given.
    queueOrEmpty(site.id),
    // Free with its written articles waiting to be published: why nothing new is written (lib/plans/free-publish-hold.ts).
    freePublishHold(site.id),
    plannedArticlesV3(site.id),
  ]);
  const research = researchMode(site.id);
  // Starter (lib/plans/starter.ts LOCKED_ON_STARTER): the plan as a list with its dates, without the calendar, and search terms without their topics.
  const starter = await isStarterWebsite(site.id);
  // The list is the 12 Dec page's, so Starter has that page whatever the switch.
  const v3 = flowPage ?? (starter ? { free: null, plan: null } : null);

  return (
    <>
      {/* The page's heading first, then the research notice (outside review, 2026-11-27: it opened on the banner, with no heading). */}
      {/* The 12 Dec design carries its own heading, research marker and Free hold (content/planned-articles.tsx). */}
      {v3 ? null : <PageHeader title={t.app.nav.plannedArticles} />}
      {v3 ? null : <ResearchStatus mode={research} locale={locale} />}
      {!v3 && hold.held ? <FreePlanNotice locale={locale} reason="publishFirst" websiteId={site.id} source="content:publish-first" className="mb-4" /> : null}
      {starter ? <StarterNotice locale={locale} reason="calendar" websiteId={site.id} className="mb-4" /> : null}
      <ResearchTabs
        // A new ?tab / ?filter (a link from the dashboard while already here) opens on it.
        key={`${initialTab ?? ""}:${initialFilter ?? ""}`}
        websiteId={site.id}
        queue={queue}
        pc={PUBLISHING_CENTER[locale]}
        initialTab={initialTab}
        initialFilter={initialFilter}
        keywords={starter ? keywords.map((keyword) => ({ ...keyword, clusterName: null })) : keywords}
        starter={starter}
        // In the Free 3-article flow the days are the flow's: the next article tomorrow, then one a day.
        calendar={v3?.plan ? flowCalendar(calendar, articles, v3.plan) : calendar}
        articles={articles.map((article) => ({ ...article, title: articleTitleText(article.title, locale) }))}
        researching={researchInFlight(site)}
        monthUsedUp={allowance.usedUp}
        keywordExamples={keywordExamples(site)}
        t={t.app.research}
        tCalendar={t.app.calendar}
        tCommon={t.app.common}
        tStatus={t.app.status}
        locale={locale}
        v3={v3 ? { free: v3.free, copy: DEC12_S2_COPY[locale], last: DEC16_FREE_FLOW[locale], research: research !== "off" } : null}
      />
    </>
  );
}
