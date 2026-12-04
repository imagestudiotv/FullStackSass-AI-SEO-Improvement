import {
  AlertTriangle,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  FileText,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

import type { QueueState } from "@/lib/articles/publishing-queue-state";
import { cn } from "@/lib/utils";

/**
 * The publishing centre's colours (client design, 2026-12-04,
 * repget-publishing-experience-v2.html: .badge, .daytag, .legend .dot,
 * .dayarticle). One place, so a badge, a calendar tag and a legend dot of the
 * same state can never disagree.
 *
 *  green   ready to publish, published
 *  orange  ready to review, writing (the accent)
 *  amber   needs attention
 *  blue    scheduled
 *  grey    planned
 */
export const QUEUE_ICON: Record<QueueState, LucideIcon> = {
  approved: CircleCheck,
  review: FileText,
  warning: AlertTriangle,
  scheduled: Clock,
  published: Check,
  planned: CalendarDays,
  writing: RefreshCw,
};

const GREEN_BADGE = "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300";
const ORANGE_BADGE = "border-orange-200 bg-orange-50 text-primary dark:border-primary/30 dark:bg-primary/10";

export const QUEUE_BADGE_TONE: Record<QueueState, string> = {
  approved: GREEN_BADGE,
  published: GREEN_BADGE,
  review: ORANGE_BADGE,
  writing: ORANGE_BADGE,
  warning: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
  scheduled: "border-blue-100 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300",
  planned: "border-border bg-muted text-muted-foreground",
};

/** A calendar day's tag ("2 to review"): bold for the two the customer acts on, as the design. */
export const QUEUE_TAG_TONE: Record<QueueState, string> = {
  approved: "bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  review: "bg-orange-100 font-semibold text-orange-800 dark:bg-primary/15 dark:text-primary",
  writing: "bg-orange-100 font-semibold text-orange-800 dark:bg-primary/15 dark:text-primary",
  warning: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  scheduled: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
  published: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
  planned: "bg-muted text-muted-foreground",
};

/** The legend's dots. */
export const QUEUE_DOT_TONE: Record<QueueState, string> = {
  approved: "bg-emerald-500",
  published: "bg-emerald-500",
  review: "bg-primary",
  writing: "bg-primary",
  warning: "bg-amber-400",
  scheduled: "bg-blue-400",
  planned: "bg-neutral-300 dark:bg-neutral-600",
};

export function QueueBadge({ state, label, className }: { state: QueueState; label: string; className?: string }) {
  const Icon = QUEUE_ICON[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[0.7rem] font-semibold leading-snug",
        QUEUE_BADGE_TONE[state],
        className,
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  );
}
