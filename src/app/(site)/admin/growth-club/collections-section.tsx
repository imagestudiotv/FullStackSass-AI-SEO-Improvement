import { getCollectionsAdmin } from "@/lib/admin/growth-club-collections";
import { formatDate } from "@/lib/i18n/format";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { AdminSection } from "../_ui/page";
import { CollectionRemoveButton } from "./collection-controls";

const when = (value: Date | null) => (value ? formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "-");
const REASONS: Record<string, string> = FEED_COPY.en.menu.reasons;

/** Business collections (Business Discovery): the reported and removed ones, and the newest, to remove or restore. */
export async function CollectionsSection() {
  const { reported, newest } = await getCollectionsAdmin();
  return (
    <>
      <AdminSection title="Reported collections" description="Members' business collections stay live when reported; remove one here (it can be restored).">
        {reported.length === 0 ? (
          <p className="text-sm text-muted-foreground">No reported collections.</p>
        ) : (
          <ul className="divide-y">
            {reported.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium">
                    {item.name}{" "}
                    <span className="text-muted-foreground">
                      by {item.businessName} @{item.handle}
                    </span>{" "}
                    · {item.reportCount} report{item.reportCount === 1 ? "" : "s"}
                    {item.reportedAt ? ` · ${when(item.reportedAt)}` : ""}
                    {item.visibility === "private" ? " · private now" : ""}
                    {item.removedAt ? ` · removed by ${item.removedBy ?? "an administrator"}` : ""}
                  </p>
                  {item.description ? <p className="text-sm text-muted-foreground">{item.description}</p> : null}
                  {item.reports.length > 0 ? (
                    <ul className="space-y-1 border-l-2 pl-3">
                      {item.reports.map((report, index) => (
                        <li key={index} className="text-xs">
                          <span className="font-medium">{report.reason ? (REASONS[report.reason] ?? report.reason) : "No reason given"}</span>
                          <span className="text-muted-foreground"> · {when(report.createdAt)}</span>
                          {report.context ? <span className="block whitespace-pre-line text-muted-foreground">{report.context}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                <CollectionRemoveButton collectionId={item.id} removed={item.removedAt !== null} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
      <AdminSection title="Newest collections" description="The latest public business collections nobody reported.">
        {newest.length === 0 ? (
          <p className="text-sm text-muted-foreground">No collections yet.</p>
        ) : (
          <ul className="divide-y">
            {newest.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-medium">
                    {item.name}{" "}
                    <span className="text-muted-foreground">
                      by {item.businessName} @{item.handle}
                    </span>{" "}
                    · {when(item.createdAt)}
                  </p>
                  {item.description ? <p className="text-sm text-muted-foreground">{item.description}</p> : null}
                </div>
                <CollectionRemoveButton collectionId={item.id} removed={false} />
              </li>
            ))}
          </ul>
        )}
      </AdminSection>
    </>
  );
}
