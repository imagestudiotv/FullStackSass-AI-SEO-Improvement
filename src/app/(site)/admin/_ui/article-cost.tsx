import type { StageCost } from "@/lib/articles/article-budget";
import { costText, knownUsd, type ArticleCost } from "@/lib/articles/article-cost";
import { usdText } from "@/lib/spending/usd";
import { cn } from "@/lib/utils";

import { AdminSection } from "./page";

const calls = (count: number) => `${count} ${count === 1 ? "call" : "calls"}`;
/** "not recorded" where nothing is known: a missing cost is never $0. */
const amount = (cost: StageCost) => costText(cost) ?? "Not recorded";

/** One article's cost in a list. `costs` null: they could not be read. */
export function ArticleCostCell({ costs, articleId, className }: { costs: ReadonlyMap<string, ArticleCost> | null; articleId: string; className?: string }) {
  if (!costs) return <span className={cn("text-muted-foreground", className)}>Unavailable</span>;
  const cost = costs.get(articleId);
  if (!cost) return <span className={cn("text-muted-foreground", className)}>Not recorded</span>;
  const notes = [
    cost.complete ? null : "partly recorded",
    cost.total.unknownCalls > 0 ? `${calls(cost.total.unknownCalls)} without a cost` : null,
  ].filter(Boolean);
  return (
    <span
      className={cn("block", className)}
      title={`Words ${amount(cost.words)} · Images ${amount(cost.images)} · Banners ${amount(cost.banners)} · Other ${amount(cost.other)}`}
    >
      {amount(cost.total)}
      {notes.length ? <span className="block max-w-32 text-xs whitespace-normal text-muted-foreground">{notes.join(", ")}</span> : null}
    </span>
  );
}

function Line({ label, cost, detail, part = false, total = false }: { label: string; cost: StageCost; detail?: string; part?: boolean; total?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5", part && "pl-4 text-muted-foreground", total && "border-t font-semibold")}>
      <dt className="min-w-0">
        {label}
        {detail ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">{detail}</span> : null}
      </dt>
      <dd className="shrink-0 text-right tabular-nums">
        {amount(cost)}
        {cost.unknownCalls > 0 && knownUsd(cost) > 0 ? (
          <span className="block text-xs font-normal text-muted-foreground">+ {calls(cost.unknownCalls)} without a cost</span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * What one article cost, part by part. `cost` undefined: the costs could not
 * be read. `setup`: what analysing the website and planning its topics cost,
 * which belongs to the website and is in no article's figures.
 */
export function ArticleCostBox({ cost, setup, className }: { cost: ArticleCost | null | undefined; setup?: StageCost | null; className?: string }) {
  return (
    <AdminSection title="Cost of this article" description="What RepGet paid its services for it." className={className}>
      {cost === undefined ? (
        <p className="text-sm text-muted-foreground">The costs could not be read. Reload the page to try again.</p>
      ) : cost === null ? (
        <p className="text-sm text-muted-foreground">Not recorded. This article is older than the cost records, or was not written by RepGet.</p>
      ) : (
        <div className="space-y-3 text-sm">
          <dl>
            <Line label="Words" cost={cost.words} />
            <Line part label="Research" cost={cost.wordStages.research} />
            <Line part label="Writing" cost={cost.wordStages.writing} />
            <Line part label="Checks" cost={cost.wordStages.checks} />
            <Line part label="Corrections" cost={cost.wordStages.corrections} />
            <Line label="Images" cost={cost.images} detail={`${cost.pictures} ${cost.pictures === 1 ? "picture" : "pictures"} made`} />
            <Line label="HTML banners and graphics" cost={cost.banners} />
            <Line part label="Banner words" cost={cost.bannerParts.words} detail={cost.bannerWordsReused ? "reused, no new call" : undefined} />
            <Line part label="Graphics" cost={cost.bannerParts.graphics} />
            <Line label="Other" cost={cost.other} detail="translations, indexing" />
            <Line total label="Total" cost={cost.total} />
          </dl>
          <p className="text-muted-foreground">
            {knownUsd(cost.wasted) === 0 && cost.wasted.unknownCalls === 0
              ? "Nothing was spent on failed tries."
              : `Of this, on earlier or failed tries: ${amount(cost.wasted)}${cost.wasted.unknownCalls > 0 && knownUsd(cost.wasted) > 0 ? ` + ${calls(cost.wasted.unknownCalls)} without a cost` : ""}.`}
          </p>
          <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
            {cost.complete ? null : <li>Partly recorded: the writing itself is not in the records, so the real cost is higher.</li>}
            {cost.total.unknownCalls > 0 ? <li>{calls(cost.total.unknownCalls)} gave no cost (for example a request that timed out), so the real cost can be higher.</li> : null}
            {cost.total.estimatedUsd > 0 ? <li>&quot;About&quot;: {usdText(cost.total.estimatedUsd)} of the total is a fixed list price, not a figure from the service.</li> : null}
            {setup && (knownUsd(setup) > 0 || setup.unknownCalls > 0) ? (
              <li>Not included: analysing this website and planning its topics, {amount(setup)} in all since it was added.</li>
            ) : null}
          </ul>
        </div>
      )}
    </AdminSection>
  );
}
