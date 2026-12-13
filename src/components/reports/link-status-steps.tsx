import type { CustomerLinkStatus, LinkTimeline } from "@/lib/backlinks/v2/customer-status";
import type { Locale } from "@/lib/i18n/config";
import { LINK_STATUS_COPY } from "@/lib/i18n/dec12-s8";
import { format, formatDate } from "@/lib/i18n/format";
import type { Direction } from "@/lib/reporting/backlinks";
import { cn } from "@/lib/utils";

/**
 * Backlink matching v2: one partner link's status with the date of each step
 * reached - Pending, Placed, Verified, then Removed or Replaced - and when it
 * was last checked. Shown under the link's status on Earned Backlinks and
 * Hosted links while the switch is on (lib/backlinks/v2/customer-status.ts).
 */

const ORDER: CustomerLinkStatus[] = ["pending", "placed", "verified"];

const TONE: Record<CustomerLinkStatus, string> = {
  pending: "text-muted-foreground",
  placed: "text-info",
  verified: "text-success",
  removed: "text-danger",
  replaced: "text-muted-foreground",
};

export function LinkStatusSteps({ timeline, direction, locale }: { timeline: LinkTimeline; direction: Direction; locale: Locale }) {
  const copy = LINK_STATUS_COPY[locale] ?? LINK_STATUS_COPY.en;
  const day = (iso: string) => formatDate(iso, locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const at: Record<CustomerLinkStatus, string | null> = {
    pending: timeline.pendingAt,
    placed: timeline.placedAt,
    verified: timeline.verifiedAt,
    removed: timeline.removedAt,
    replaced: timeline.replacedAt,
  };
  const ended = timeline.status === "removed" || timeline.status === "replaced";
  const steps: CustomerLinkStatus[] = [...ORDER.filter((step) => at[step] !== null), ...(ended ? ["removed" as const] : [])];
  if (timeline.status === "replaced") steps.push("replaced");

  return (
    <div className="mt-1 space-y-0.5 text-[11px] leading-snug">
      <ol aria-label={copy.label} className="flex flex-wrap gap-x-1.5 gap-y-0.5">
        {steps.map((step, index) => (
          <li key={step} className={cn("whitespace-nowrap", step === timeline.status ? cn("font-medium", TONE[step]) : "text-muted-foreground")}>
            {index > 0 ? <span aria-hidden="true">→ </span> : null}
            {at[step] ? format(copy.stepAt, { step: copy.status[step], date: day(at[step]!) }) : copy.status[step]}
          </li>
        ))}
      </ol>
      {timeline.status === "removed" ? (
        <p className="text-danger">{direction === "received" ? copy.removedReceived : copy.removedGiven}</p>
      ) : null}
      {timeline.status === "replaced" && timeline.replacedAt ? (
        <p className="text-muted-foreground">{format(copy.replaced, { date: day(timeline.replacedAt) })}</p>
      ) : null}
      {timeline.checkedAt ? <p className="text-muted-foreground">{format(copy.lastChecked, { date: day(timeline.checkedAt) })}</p> : null}
    </div>
  );
}
