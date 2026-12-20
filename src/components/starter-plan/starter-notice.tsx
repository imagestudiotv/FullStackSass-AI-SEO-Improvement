import { Sparkles } from "lucide-react";
import Link from "next/link";

import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { STARTER_COPY, STARTER_VALUES } from "@/lib/i18n/starter-plan";

/** The website's plans on the billing page, where Starter moves up to Grow. */
export const starterUpgradeHref = (websiteId: string) => `/billing?site=${encodeURIComponent(websiteId)}#plan`;

/**
 * One line on a page Starter has less of than Grow, with the way to Grow:
 * the monthly audit and AI visibility check, and the parts in
 * LOCKED_ON_STARTER (lib/plans/starter.ts). Rendered only for a website on
 * Starter: the page asks isStarterWebsite first.
 */
export function StarterNotice({
  locale,
  reason,
  websiteId,
  title,
  className = "",
}: {
  locale: Locale;
  reason: "audit" | "visibility" | "calendar" | "clustering" | "repurposing" | "reports";
  websiteId: string;
  /** A heading over the line, for a whole page that comes with Grow. */
  title?: string;
  className?: string;
}) {
  const t = STARTER_COPY[locale];
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm ${className}`} data-starter-notice={reason}>
      <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1 basis-60">
        {title ? <h2 className="font-semibold text-foreground">{title}</h2> : null}
        <p className={title ? "text-muted-foreground" : "font-medium text-foreground"}>{format(t[reason], STARTER_VALUES)}</p>
      </div>
      <Link href={starterUpgradeHref(websiteId)} className="inline-flex h-9 shrink-0 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
        {t.seeGrow}
      </Link>
    </div>
  );
}
