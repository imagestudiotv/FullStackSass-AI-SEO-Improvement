import { ArrowRight, FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import { readyCount, type QueueCounts } from "@/lib/articles/publishing-queue-state";
import { format, plural } from "@/lib/i18n/format";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";

/**
 * "3 articles are waiting for your next action" (client design, 2026-12-04,
 * repget-publishing-experience-v2.html: .plan-banner in planned()), under the
 * research notice on Planned Articles: what waits on the customer, in
 * numbers, and the one button that opens the Articles tab on "Ready".
 */
export function planBannerText(counts: QueueCounts, pc: PublishingCenterCopy): { title: string; line: string } {
  const waiting = readyCount(counts);
  const attention = counts.warning > 0 ? format(pc.bannerAttention, { count: counts.warning }) : "";
  return {
    title: waiting > 0 ? plural(pc.bannerTitle, waiting) : pc.bannerNone,
    line: `${format(pc.bannerCounts, { approved: counts.approved, review: counts.review })}${attention}. ${pc.bannerHelp}`,
  };
}

export function PlanBanner({
  counts,
  pc,
  onReview,
  showing,
}: {
  counts: QueueCounts;
  pc: PublishingCenterCopy;
  /** Opens the Articles tab: on "Ready" when something waits, on every article otherwise. */
  onReview: () => void;
  /** The tab and filter the button opens are already on screen. */
  showing: boolean;
}) {
  const waiting = readyCount(counts);
  const { title, line } = planBannerText(counts, pc);

  return (
    <section
      aria-label={title}
      className="mb-4 flex flex-wrap items-center gap-2 rounded-[10px] border border-orange-200 bg-orange-50/60 px-4 py-3 sm:flex-nowrap sm:gap-3 dark:border-primary/30 dark:bg-primary/10"
    >
      <div className="hidden size-10 shrink-0 place-items-center rounded-[10px] border border-orange-200 bg-orange-100 text-primary sm:grid dark:border-primary/30 dark:bg-primary/15">
        <FileText className="size-5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-[0.95rem] font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">{line}</p>
      </div>
      <Button
        type="button"
        variant={waiting > 0 ? "default" : "outline"}
        onClick={onReview}
        disabled={showing}
        className="h-9 w-full shrink-0 sm:w-auto"
      >
        <ArrowRight className="size-4" aria-hidden="true" />
        {waiting > 0 ? pc.queueCta : pc.viewArticles}
      </Button>
    </section>
  );
}
