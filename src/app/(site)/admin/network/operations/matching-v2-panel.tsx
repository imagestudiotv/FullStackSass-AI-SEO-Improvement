import { ShieldCheck } from "lucide-react";

import { requireAdmin } from "@/lib/admin/guard";
import { profileSummary } from "@/lib/backlinks/v2/profiles";
import { CONNECTION_FRESH_DAYS, MIN_INDEXED_PAGES, MIN_LIVE_ARTICLES } from "@/lib/backlinks/v2/quality";
import { MAX_HOST_MONTHLY_CAP, readMatchingV2Settings } from "@/lib/backlinks/v2/settings";
import { WEIGHTS } from "@/lib/backlinks/v2/weights";
import { formatDate, formatNumber } from "@/lib/i18n/format";

import { AdminFacts, AdminSection } from "../../_ui/page";
import { AdminStatus } from "../../_ui/status";
import { MatchingV2Form } from "./matching-v2-form";

const n = (value: number) => formatNumber(value, "en");
const when = (date: Date | null) =>
  date ? `${formatDate(date, "en", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC` : "never";

/**
 * Operations -> Backlink matching v2: the switch (default OFF), the monthly
 * cap per host, and the site profiles behind the ranking.
 */
export async function MatchingV2Panel() {
  await requireAdmin();
  const [settings, profiles] = await Promise.all([readMatchingV2Settings(), profileSummary()]);
  const weights = Object.entries(WEIGHTS)
    .map(([key, weight]) => `${key.replace(/([A-Z])/g, " $1").toLowerCase()} ${Math.round(weight * 100)}%`)
    .join(", ");

  return (
    <AdminSection
      id="matching-v2"
      title="Backlink matching v2"
      description="Ranks partner websites for each article by a match score, with one-click Place link, and re-checks verified links monthly. Off: everything works as before."
      actions={settings.enabled ? <AdminStatus tone="info" icon={ShieldCheck} label="On" /> : <AdminStatus tone="neutral" label="Off" />}
    >
      <div className="space-y-4 text-sm">
        <AdminFacts
          items={[
            { label: "Monthly cap per host", value: <span className="tabular-nums">{n(settings.cap)} partner links</span> },
            {
              label: "Site profiles",
              value: (
                <span className="tabular-nums">
                  {n(profiles.total)} computed · {n(profiles.eligible)} eligible · last {when(profiles.lastComputedAt)}
                </span>
              ),
            },
            { label: "Score", value: weights },
            {
              label: "Eligible when",
              value: `connected and seen in the last ${CONNECTION_FRESH_DAYS} days, at least ${MIN_INDEXED_PAGES} indexed pages, ${MIN_LIVE_ARTICLES}+ live article, no spam signals`,
            },
            {
              label: "Last change",
              value: settings.updatedBy ? `${settings.updatedBy}, ${when(settings.updatedAt)}${settings.reason ? ` - ${settings.reason}` : ""}` : "never",
            },
          ]}
        />
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground marker:text-muted-foreground/60">
          <li>
            Never a link swap, no loop within 90 days, the monthly cap per host, the same website not linked from the same host twice in 180 days - on every
            Place link while on. One-click places at most 2 partner links per article.
          </li>
          <li>Profiles are recomputed every Monday; the monthly re-check marks a link removed when it is missing on checks a week or more apart and queues a replacement. Nothing is refunded automatically.</li>
        </ul>
        {!settings.enabled && profiles.total === 0 ? (
          <p role="status" className="rounded-md border border-warning/25 bg-warning-soft px-3 py-2 text-sm text-warning">
            No site profiles yet. Click Recompute profiles and wait for it to finish before turning the switch on.
          </p>
        ) : null}
        <MatchingV2Form enabled={settings.enabled} cap={settings.cap} maxCap={MAX_HOST_MONTHLY_CAP} />
      </div>
    </AdminSection>
  );
}
