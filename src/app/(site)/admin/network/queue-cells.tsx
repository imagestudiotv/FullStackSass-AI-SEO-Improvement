import Link from "next/link";
import type { ReactNode } from "react";

import type { QueueArticle } from "@/lib/admin/network";
import { cn } from "@/lib/utils";

import { AdminStatus } from "../_ui/status";

/**
 * The review queue's Article and Review cells (Waiting for review and
 * Approved, not yet published).
 *
 * Phones (below md) hide the Website and Review columns, so what they hold
 * comes under the title here: the domain, "Nth article · N published · plan",
 * and the review pills with the due/overdue marker first. Without the Review
 * column the title has the room to show itself (two lines at most, then an
 * ellipsis) - beside it, it was cut to "SEO Writi..." (live test, 2026-12-15).
 * Desktop shows these in their own columns, unchanged.
 */
export function QueueArticleCell({ article, review = false, cost }: { article: QueueArticle; review?: boolean; /** The Cost column's content, for phones. */ cost?: ReactNode }) {
  return (
    <>
      <Link
        href={`/admin/network/${article.id}`}
        className="line-clamp-2 rounded-sm font-medium underline-offset-4 outline-none wrap-anywhere hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {article.title}
      </Link>
      <span className="block [overflow-wrap:anywhere] text-xs text-muted-foreground md:hidden">{article.domain}</span>
      <QueueArticleFacts article={article} className="md:hidden" />
      {cost ? <span className="flex gap-x-1 text-xs text-muted-foreground md:hidden">Cost: {cost}</span> : null}
      {review ? (
        <ReviewPills article={article} className="mt-1.5 md:hidden" />
      ) : article.dueMarker ? (
        <span className="mt-1.5 flex md:hidden">
          <DueMarker label={article.dueMarker} />
        </span>
      ) : null}
    </>
  );
}

/** Which of its website's articles, the website's plan (client, 2026-12-12), and the article's age. */
export function QueueArticleFacts({ article, className }: { article: QueueArticle; className?: string }) {
  return (
    <span className={cn("block text-xs text-muted-foreground", className)}>
      {article.sequenceLabel} · {article.planLabel} · {article.age}
    </span>
  );
}

/**
 * Where it stands in review: due/overdue and a trial about to end first, then
 * pending or changed, first article, sources to check. An article with
 * automatic checks says why it waits and what to do next instead of "Pending"
 * and "Check sources": its one approval covers the sources.
 */
export function ReviewPills({ article, className }: { article: QueueArticle; className?: string }) {
  const { trial, waiting } = article;
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {article.dueMarker ? <DueMarker label={article.dueMarker} /> : null}
      {trial ? <AdminStatus tone="danger" label={trial} title="The customer's free trial ends soon: review this one first" /> : null}
      {article.reviewStatus === "approved" ? (
        <AdminStatus tone="warning" label="Changed since approval" title="Approved earlier, then changed - held until it is approved again" />
      ) : waiting ? (
        <AdminStatus tone={waiting.tone} label={waiting.label} />
      ) : (
        <AdminStatus tone="pending" label="Pending" />
      )}
      {/* A new customer's first article: shown first, to be ready quickly. */}
      {article.firstArticle ? <AdminStatus tone="info" label="First article" title="Nothing of this website is published yet - a new customer is waiting" /> : null}
      {article.researchHeld && !waiting ? <AdminStatus tone="warning" label="Check sources" title="Its sources are flagged: check them on the review page before approving" /> : null}
      {waiting && article.reviewStatus !== "approved" ? (
        <span className="block w-full max-w-56 whitespace-normal text-xs text-muted-foreground">{waiting.next}</span>
      ) : null}
    </div>
  );
}

function DueMarker({ label }: { label: string }) {
  return <AdminStatus tone="danger" label={label} title="Delivery is within 6 hours, or past: review this one first" />;
}
