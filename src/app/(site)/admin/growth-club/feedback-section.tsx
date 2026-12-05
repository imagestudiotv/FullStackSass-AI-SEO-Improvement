import { getReportedFeedback } from "@/lib/admin/growth-club-feedback";
import { formatDate } from "@/lib/i18n/format";

import { AdminSection } from "../_ui/page";
import { FeedbackRemoveButton } from "./feedback-controls";

const when = (value: Date | null) => (value ? formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "-");

/** Reported profile feedback (the profile's Feedback tab): remove or restore. */
export async function ReportedFeedbackSection() {
  const items = await getReportedFeedback();
  return (
    <AdminSection title="Reported profile feedback" description="Feedback on a profile stays live when reported; remove it here (it can be restored).">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reported feedback.</p>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-medium">
                  {item.businessName} <span className="text-muted-foreground">@{item.handle}</span> on @{item.aboutHandle} · {item.reportCount} report{item.reportCount === 1 ? "" : "s"} · {when(item.reportedAt)}
                  {item.removedAt ? " · removed" : ""}
                </p>
                <p className="text-sm whitespace-pre-line text-muted-foreground">{item.body.slice(0, 600)}</p>
              </div>
              <FeedbackRemoveButton feedbackId={item.id} removed={item.removedAt !== null} />
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
