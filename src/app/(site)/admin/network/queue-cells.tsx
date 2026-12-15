import Link from "next/link";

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
export function QueueArticleCell({ article, review = false }: { article: QueueArticle; review?: boolean }) {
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

/** Which of its website's articles, and the website's plan (client, 2026-12-12). */
export function QueueArticleFacts({ article, className }: { article: QueueArticle; className?: string }) {
  return (
    <span className={cn("block text-xs text-muted-foreground", className)}>
      {article.sequenceLabel} · {article.planLabel}
    </span>
  );
}

/** Where it stands in review: due/overdue first, then pending or changed, first article, sources to check. */
export function ReviewPills({ article, className }: { article: QueueArticle; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {article.dueMarker ? <DueMarker label={article.dueMarker} /> : null}
      {article.reviewStatus === "approved" ? (
        <AdminStatus tone="warning" label="Changed since approval" title="Approved earlier, then changed - held until it is approved again" />
      ) : (
        <AdminStatus tone="pending" label="Pending" />
      )}
      {/* A new customer's first article: shown first, to be ready quickly. */}
      {article.firstArticle ? <AdminStatus tone="info" label="First article" title="Nothing of this website is published yet - a new customer is waiting" /> : null}
      {article.researchHeld ? <AdminStatus tone="warning" label="Check sources" title="Its sources are flagged: check them on the review page before approving" /> : null}
    </div>
  );
}

function DueMarker({ label }: { label: string }) {
  return <AdminStatus tone="danger" label={label} title="Delivery is within 6 hours, or past: review this one first" />;
}
