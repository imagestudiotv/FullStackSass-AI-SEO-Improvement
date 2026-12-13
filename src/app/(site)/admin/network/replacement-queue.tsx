import { Repeat2 } from "lucide-react";
import Link from "next/link";

import { requireAdmin } from "@/lib/admin/guard";
import { openReplacements, REPLACEMENTS_LISTED } from "@/lib/backlinks/v2/replacements";
import { matchingV2Enabled } from "@/lib/backlinks/v2/settings";
import { formatDate, formatNumber } from "@/lib/i18n/format";

import { AdminSection } from "../_ui/page";
import { AdminEmpty } from "../_ui/states";
import { DismissReplacementButton } from "./replacement-actions";

const n = (value: number) => formatNumber(value, "en");
const day = (value: Date) => formatDate(value, "en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Backlink matching v2 on the review queue page: partner links the monthly
 * re-check found removed, each with the best hosts for a replacement (ranked
 * by the same score). A suggested host opens its oldest article waiting for
 * review with ?replaces=<the removed link>; placing the link for the same
 * website from the ranked list there marks that old link replaced.
 * Nothing renders while the switch is off.
 */
export async function ReplacementQueue() {
  await requireAdmin();
  if (!(await matchingV2Enabled())) return null;
  const open = await openReplacements();

  return (
    <AdminSection
      id="replacements"
      title={`Replacement links needed (${n(open.length)}${open.length >= REPLACEMENTS_LISTED ? "+" : ""})`}
      description="Backlink matching v2: verified links the monthly re-check found gone on checks a week or more apart. Nothing has been refunded - use Missing on recent checks for that. Open a suggested host to place the replacement in its oldest waiting article."
      className="scroll-mt-20"
      bodyClassName="p-0"
    >
      {open.length === 0 ? (
        <AdminEmpty filtering={false} icon={Repeat2} noun="links" title="No link needs replacing." />
      ) : (
        <ul className="divide-y">
          {open.map((item) => (
            <li key={item.placementId} className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto]">
              <div className="min-w-0 space-y-0.5 text-sm">
                <p className="font-medium [overflow-wrap:anywhere]">{item.beneficiaryDomain}</p>
                <p className="font-mono text-xs [overflow-wrap:anywhere] text-muted-foreground">{item.targetUrl}</p>
                <p className="text-xs text-muted-foreground">
                  Was on {item.oldHostDomain ?? "a deleted website"} · gone since {day(item.detectedAt)}
                </p>
              </div>
              <div className="min-w-0">
                {item.hosts.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No eligible host right now (topic, language, caps or link loops rule them out).</p>
                ) : (
                  <ol className="space-y-1.5" aria-label={`Suggested hosts for ${item.beneficiaryDomain}`}>
                    {item.hosts.map((host) => (
                      <li key={host.websiteId} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                        <span className="rounded border px-1.5 font-semibold tabular-nums">{host.score}</span>
                        {host.articleId ? (
                          <Link
                            href={`/admin/network/${host.articleId}?replaces=${item.placementId}`}
                            className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
                          >
                            {host.domain}
                          </Link>
                        ) : (
                          <span className="font-medium [overflow-wrap:anywhere]">{host.domain}</span>
                        )}
                        <span className="text-muted-foreground [overflow-wrap:anywhere]">{host.why.join(" · ")}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              <div className="flex items-start lg:justify-end">
                <DismissReplacementButton placementId={item.placementId} domain={item.beneficiaryDomain} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
