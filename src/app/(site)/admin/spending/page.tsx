import { getReuseBannersControl, getReuseBannersCounts } from "@/lib/admin/banner-reuse";
import { getBatchArticlesControl } from "@/lib/admin/batch-articles";
import { getLowerCostControl } from "@/lib/admin/lower-cost";
import { getSpending, type ArticleAverage } from "@/lib/admin/spending-data";
import { QUALITY_WRITER_MODEL } from "@/lib/ai/article-tasks";
import { lowerCostEstimate } from "@/lib/articles/article-budget";
import { usdText } from "@/lib/spending/usd";
import { formatNumber } from "@/lib/i18n/format";
import { PRICING } from "@/lib/usage";

import { AdminPage, AdminPageHeader, AdminSection, AdminStat } from "../_ui/page";
import { BannerReuseControl } from "./banner-reuse-control";
import { BatchArticlesControl } from "./batch-articles-control";
import { LowerCostControl } from "./lower-cost-control";
import { ServiceCard } from "./service-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "Spending" };

const n = (value: number) => formatNumber(value, "en");

/**
 * What RepGet pays its outside services and what it was for, the most each
 * may cost (lib/spending/limits.ts), "Lower-cost articles", "Half-price
 * daily articles" and "Reuse article banners". Every figure
 * is a recorded cost; this page asks no service anything.
 */
export default async function AdminSpendingPage() {
  const [spending, lowerCost, batchArticles, reuseBanners, reuseCounts] = await Promise.all([
    getSpending(),
    getLowerCostControl(),
    getBatchArticlesControl(),
    getReuseBannersControl(),
    getReuseBannersCounts(),
  ]);
  const { services, total, average, limitsReady } = spending;
  const estimate = lowerCostEstimate({ prices: PRICING.llm, model: QUALITY_WRITER_MODEL });
  const unknown = services.reduce((sum, one) => sum + one.unknownCalls, 0);
  const perArticle = average.perArticle ? Object.values(average.perArticle).reduce((sum, part) => sum + part, 0) : null;

  return (
    <AdminPage>
      <AdminPageHeader
        title="Spending"
        description="What RepGet pays its outside services, from the calls it recorded. Days and months are UTC. The services' own invoices can differ a little."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat label="Today" value={usdText(total.today)} />
        <AdminStat label="This month" value={usdText(total.month)} />
        <AdminStat
          label="Last 30 days"
          value={usdText(total.last30)}
          hint={unknown ? `${n(unknown)} ${unknown === 1 ? "call" : "calls"} gave no cost and ${unknown === 1 ? "is" : "are"} not in it.` : undefined}
        />
        <AdminStat
          label="Average per article"
          value={perArticle === null ? "No articles" : usdText(perArticle)}
          hint={perArticle === null ? "None was written in the last 30 days." : `${n(average.articles)} written in the last 30 days`}
        />
      </div>

      <AverageSection average={average} total={perArticle} />

      <AdminSection
        id="services"
        title="Services and limits"
        description={
          <>
            A limit is the most a service may cost in one UTC day or month; empty means no limit. When it is reached, RepGet makes no new paid calls to that service
            until the next day or month, or until you raise it. A few calls already running can still pass it slightly. Articles wait and go on by themselves; customers
            see a short message where a tool cannot answer. The team gets an email at 80% and when a limit is reached.
          </>
        }
      >
        {limitsReady ? null : (
          <p role="status" className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
            Limits cannot be set yet, and the costs of RepGet&apos;s own blog and free tools are not counted: the database update for this page is not applied, or could not be
            read.
          </p>
        )}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          {services.map((service) => (
            <ServiceCard key={service.service} data={service} canEdit={limitsReady} />
          ))}
        </div>
      </AdminSection>

      <AdminSection id="lower-cost-articles" title="Lower-cost articles" description="Cheaper pictures, research, outlines, checks and corrections for new articles, with firm word limits. The article text stays on Opus. Choose which websites use it.">
        <LowerCostControl initial={lowerCost} estimate={estimate} />
      </AdminSection>

      <AdminSection
        id="half-price-daily-articles"
        title="Half-price daily articles"
        description="Scheduled articles after a website's first are sent to Claude at half price and can take a few hours. The first article and anything a person starts stay fast. Choose which websites use it."
      >
        <BatchArticlesControl initial={batchArticles} estimate={estimate} />
      </AdminSection>

      <AdminSection
        id="reuse-article-banners"
        title="Reuse article banners"
        description="Banner words that passed every check are saved and used again for the same website's next articles, instead of a new call each time. Choose which websites use it."
      >
        <BannerReuseControl initial={reuseBanners} counts={reuseCounts} />
      </AdminSection>
    </AdminPage>
  );
}

function AverageSection({ average, total }: { average: ArticleAverage; total: number | null }) {
  if (!average.perArticle || total === null) return null;
  const { words, images, banners, other } = average.perArticle;
  const parts = [
    { label: "Words", detail: "research, writing, checks, corrections", value: words },
    { label: "Images", detail: "pictures and their descriptions", value: images },
    { label: "HTML banners", detail: "and graphics", value: banners },
    { label: "Other", detail: "translations, indexing", value: other },
  ];
  return (
    <AdminSection
      id="average"
      title="Average cost of one article"
      description={`Everything spent on articles in the last 30 days, failed tries included, divided by the ${n(average.articles)} that ${average.articles === 1 ? "was" : "were"} written.`}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {parts.map((part) => (
          <div key={part.label} className="min-w-0">
            <dt className="text-sm font-medium">{part.label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{usdText(part.value)}</dd>
            <dd className="mt-0.5 text-xs text-muted-foreground">
              {total > 0 ? `${Math.round((part.value / total) * 100)}% · ` : ""}
              {part.detail}
            </dd>
          </div>
        ))}
      </dl>
      {average.unknownCalls > 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          {n(average.unknownCalls)} {average.unknownCalls === 1 ? "call" : "calls"} for articles gave no cost (for example a request that timed out), so the real average can be higher.
        </p>
      ) : null}
    </AdminSection>
  );
}
