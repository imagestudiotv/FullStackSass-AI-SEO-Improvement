import { ExternalLink } from "lucide-react";

import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import { cn } from "@/lib/utils";

export type PublishedLinkCopy = Pick<PublishingCenterCopy, "viewLive" | "linkUnavailable" | "opensNewTab">;

/**
 * Beside "Published": the article on the customer's website, in a new tab, or
 * a plain line that its address is not known (client, 19 Dec 2026). Server-safe.
 */
export function PublishedLink({ url, copy, className }: { url: string | null | undefined; copy: PublishedLinkCopy; className?: string }) {
  if (!url) return <span className={cn("text-xs text-muted-foreground", className)}>{copy.linkUnavailable}</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
      className={cn(
        "inline-flex items-center gap-1 rounded-sm text-xs font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      {copy.viewLive}
      <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
      <span className="sr-only">{copy.opensNewTab}</span>
    </a>
  );
}
