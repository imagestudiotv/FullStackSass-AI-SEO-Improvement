import { ExternalLink } from "lucide-react";

import { AdminStatus, type StatusTone } from "../_ui/status";

/**
 * How an article's stored status reads in the admin: one mapping for the list
 * and the editor, so the same article never looks different on the two.
 *
 * "failed" reads "Failed" (generation failed) rather than the customer app's
 * softer "Needs attention". Server-safe: no hooks, usable from either side.
 */
const ARTICLE_STATUS: Record<string, { tone: StatusTone; label: string }> = {
  queued: { tone: "pending", label: "Queued" },
  generating: { tone: "info", label: "Generating" },
  draft: { tone: "neutral", label: "Draft" },
  published: { tone: "success", label: "Published" },
  failed: { tone: "danger", label: "Failed" },
};

/** The Status filter's choices, in lifecycle order. Every stored status is offered, "queued" included. */
export const ARTICLE_STATUS_OPTIONS = [
  { value: "all", label: "Any status" },
  ...Object.entries(ARTICLE_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
];

function fallbackLabel(status: string): string {
  const words = status.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

export function ArticleStatus({ status, className }: { status: string; className?: string }) {
  const meta = ARTICLE_STATUS[status] ?? { tone: "neutral" as const, label: fallbackLabel(status) };
  return <AdminStatus tone={meta.tone} label={meta.label} className={className} />;
}

/** "Published" as a link to the article on the customer's website, in a new tab, or a plain line that its address is not known (client, 19 Dec 2026). */
export function PublishedStatus({ liveUrl }: { liveUrl: string | null }) {
  if (!liveUrl) {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <ArticleStatus status="published" />
        <span className="text-xs text-muted-foreground">Link not available</span>
      </span>
    );
  }
  return (
    <a
      href={liveUrl}
      target="_blank"
      rel="noopener noreferrer"
      title={liveUrl}
      className="group inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArticleStatus status="published" />
      <span className="inline-flex items-center gap-1 text-xs font-medium underline-offset-4 group-hover:underline">
        Open article
        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
      </span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
