import { PageHeader } from "@/components/ui/page-header";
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

export const metadata = { title: "Planned articles" };

export const dynamic = "force-dynamic";

export default async function WebsiteContentPage({
  params,
}: PageProps<"/websites/[websiteId]/content">) {
  const { websiteId } = await params;
  const ctx = await requireWebsitePage(websiteId);
  const { site, userId } = ctx;
  const { t, locale } = await getAppMessages(userId);

  // Paywall. See lib/billing/require-plan.ts. An owner gets requirePlan on
  // the workspace that pays for this site, exactly as before. A guest is
  // judged on this website alone and, if its owner's plan has lapsed, is
  // sent to the dashboard to be told so - never into the owner's checkout.
  await requireWebsitePlan(ctx);
  const [keywords, calendar, articles, allowance] = await Promise.all([
    listKeywords(site.id),
    listCalendar(site.id),
    listArticles(site.id),
    articlesToPlan(site.id),
  ]);

  return (
    <>
      {/* The page's heading first, then the research notice (outside review, 2026-11-27: it opened on the banner, with no heading). */}
      <PageHeader title={t.app.nav.plannedArticles} />
      <ResearchStatus mode={researchMode(site.id)} locale={locale} />
      <ResearchTabs
        websiteId={site.id}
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
