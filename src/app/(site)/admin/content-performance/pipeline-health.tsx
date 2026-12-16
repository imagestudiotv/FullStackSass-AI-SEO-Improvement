import type { ReactNode } from "react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Durations, PipelineHealth } from "@/lib/admin/pipeline-health";

import { AdminSection, AdminStat } from "../_ui/page";
import { AdminStatus, type StatusTone } from "../_ui/status";

const NOT_MEASURABLE = "Not measurable";

/** "own_offer_missing" reads "Own offer missing". */
const words = (code: string) => {
  const text = code.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const share = (part: number, whole: number) => (whole === 0 ? NOT_MEASURABLE : `${Math.round((part / whole) * 100)}%`);
const utc = (at: Date) => `${at.toISOString().slice(0, 16).replace("T", " ")} UTC`;

function long(hours: number | null): string {
  if (hours === null) return NOT_MEASURABLE;
  if (hours < 1) return `${Math.round(hours * 60)} min`;
  return hours < 48 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} days`;
}

function durationHint({ p95Hours, measured, unrecorded, waiting }: Durations): string {
  return [
    `Median of ${plural(measured, "website")}`,
    p95Hours === null ? null : `95% within ${long(p95Hours)}`,
    waiting > 0 ? `${waiting} still without` : null,
    unrecorded > 0 ? `${unrecorded} with no recorded time` : null,
  ].filter(Boolean).join(" · ");
}

const WORST: Record<"block" | "unavailable" | "warning", { tone: StatusTone; label: string }> = {
  block: { tone: "danger", label: "Serious" },
  unavailable: { tone: "neutral", label: "No result" },
  warning: { tone: "warning", label: "To check" },
};
const LEVEL: Record<"info" | "warning" | "error", { tone: StatusTone; label: string }> = {
  error: { tone: "danger", label: "Failed" },
  warning: { tone: "warning", label: "Went on without it" },
  info: { tone: "neutral", label: "Note" },
};

const Empty = ({ children }: { children: ReactNode }) => <p className="p-5 text-sm text-muted-foreground">{children}</p>;

/** What the pipeline's records say (lib/admin/pipeline-health.ts). Counts and codes only; null: they could not be read. */
export function PipelineHealthSections({ health }: { health: PipelineHealth | null }) {
  if (!health) {
    return (
      <AdminSection id="article-results" title="Article results">
        <p className="text-sm text-muted-foreground">These figures could not be read. The settings on this page still work.</p>
      </AdminSection>
    );
  }
  const { whenWritten, now, checks, research, offers, fallbacks, waiting, acceptance, websites } = health;
  const recorded = health.recordedSince;
  const written = whenWritten.clear + whenWritten.held + whenWritten.blocked;
  const checked = now.clear + now.held + now.blocked + now.unreadable;
  const decided = acceptance.unchanged + acceptance.changed;
  const researched = research.reduce((total, row) => total + row.articles, 0);
  const withOffers = offers.found + offers.none;
  const period = `Last ${health.days} days`;
  // Events began after the period did: what came before is missing, not zero.
  const partial = recorded && recorded > health.since ? ` Recorded since ${utc(recorded)}.` : "";
  const age = waiting.oldest ? (health.until.getTime() - waiting.oldest.writtenAt.getTime()) / 3_600_000 : null;

  return (
    <>
      <AdminSection id="article-results" title="Article results" description={`${period}. A figure with no data says "${NOT_MEASURABLE}".`}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AdminStat
            label="Oldest article waiting for the team"
            value={waiting.count === 0 ? "None waiting" : long(age)}
            hint={[`${waiting.count} waiting now`, waiting.unrecorded > 0 ? `${waiting.unrecorded} with no recorded time` : null].filter(Boolean).join(" · ")}
            href={waiting.oldest ? `/admin/network/${waiting.oldest.id}` : undefined}
          />
          <AdminStat
            label="Approved exactly as first written"
            value={share(acceptance.unchanged, decided)}
            hint={[
              `${acceptance.unchanged} of ${decided} approved by a person; any change counts, a link the team added too`,
              acceptance.unrecorded > 0 ? `${acceptance.unrecorded} with no recorded first text` : null,
            ].filter(Boolean).join(" · ")}
          />
          <AdminStat
            label="Own offers found"
            value={share(offers.found, withOffers)}
            hint={[
              `${offers.found} of ${plural(withOffers, "checked article")}`,
              ...offers.reasons.map((row) => `${words(row.code.replace(/^own_offers_/, ""))}: ${row.articles}`),
            ].join(" · ")}
          />
          <AdminStat label="New website to first article" value={long(websites.firstDraft.medianHours)} hint={durationHint(websites.firstDraft)} />
          <AdminStat label="New website to first live article" value={long(websites.live.medianHours)} hint={durationHint(websites.live)} />
          <AdminStat label="Websites added" value={websites.added} hint={period} />
        </div>
      </AdminSection>

      <AdminSection id="automatic-checks" title="Automatic checks" description={`Articles written with "Safer articles" on.${partial}`} bodyClassName="p-0">
        <Table>
          <TableHeader><TableRow>
            <TableHead>Result</TableHead><TableHead>Clear</TableHead><TableHead>Held to check</TableHead><TableHead>Held, serious finding</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>When written{written === 0 ? <span className="block text-xs text-muted-foreground">{NOT_MEASURABLE}: nothing recorded</span> : null}</TableCell>
              {written === 0 ? <TableCell colSpan={3}>-</TableCell> : <>
                <TableCell>{whenWritten.clear}</TableCell><TableCell>{whenWritten.held}</TableCell><TableCell>{whenWritten.blocked}</TableCell>
              </>}
            </TableRow>
            <TableRow>
              <TableCell>Now, after edits
                {now.unreadable > 0 ? <span className="block text-xs text-muted-foreground">{now.unreadable} could not be read</span> : null}
                {now.capped ? <span className="block text-xs text-muted-foreground">Only the {checked} checked last</span> : null}</TableCell>
              {checked === 0 ? <TableCell colSpan={3}>No checked articles</TableCell> : <>
                <TableCell>{now.clear}</TableCell><TableCell>{now.held}</TableCell><TableCell>{now.blocked}</TableCell>
              </>}
            </TableRow>
          </TableBody>
        </Table>
        {checks.length > 0 ? <Table>
          <TableHeader><TableRow>
            <TableHead>Check that held it</TableHead><TableHead>Worst result</TableHead><TableHead>When written</TableHead><TableHead>Open now</TableHead>
          </TableRow></TableHeader>
          <TableBody>{checks.map((row) => <TableRow key={row.code}>
            <TableCell><span className="font-medium">{words(row.code)}</span><span className="block text-xs text-muted-foreground">{row.code}</span></TableCell>
            <TableCell><AdminStatus {...WORST[row.worst]} /></TableCell><TableCell>{row.whenWritten}</TableCell><TableCell>{row.now}</TableCell>
          </TableRow>)}</TableBody>
        </Table> : <Empty>No check held an article.</Empty>}
        <p className="border-t p-5 text-xs text-muted-foreground">An article a person approved over a finding still counts as held here.</p>
      </AdminSection>

      <AdminSection id="research-outcomes" title="Research outcomes" description={`${plural(researched, "article")} written or rewritten in the period.`} bodyClassName="p-0">
        {research.length > 0 ? <Table>
          <TableHeader><TableRow><TableHead>Research</TableHead><TableHead>Main reason</TableHead><TableHead>Articles</TableHead></TableRow></TableHeader>
          <TableBody>{research.map((row) => <TableRow key={`${row.status}:${row.outcome}`}>
            <TableCell>{row.status === "none" ? "No research saved" : words(row.status)}</TableCell>
            <TableCell>{row.outcome ? words(row.outcome) : "Not recorded"}</TableCell><TableCell>{row.articles}</TableCell>
          </TableRow>)}</TableBody>
        </Table> : <Empty>No articles written in this period.</Empty>}
      </AdminSection>

      <AdminSection id="fallbacks" title="Steps without their result" description={`Where the work went on without something, or stopped. The team gets an email when one repeats within a day.${partial}`} bodyClassName="p-0">
        {fallbacks.length > 0 ? <Table>
          <TableHeader><TableRow>
            <TableHead>Stage</TableHead><TableHead>What happened</TableHead><TableHead>Kind</TableHead><TableHead>Times</TableHead>
            <TableHead>Articles</TableHead><TableHead>Websites</TableHead><TableHead>Last</TableHead>
          </TableRow></TableHeader>
          <TableBody>{fallbacks.map((row) => <TableRow key={`${row.stage}:${row.code}:${row.level}`}>
            <TableCell>{words(row.stage)}</TableCell><TableCell className="font-medium">{words(row.code)}</TableCell>
            <TableCell><AdminStatus {...LEVEL[row.level]} /></TableCell><TableCell>{row.times}</TableCell>
            <TableCell>{row.articles}</TableCell><TableCell>{row.websites}</TableCell><TableCell>{utc(row.lastAt)}</TableCell>
          </TableRow>)}</TableBody>
        </Table> : <Empty>{recorded ? "Nothing recorded in this period." : `${NOT_MEASURABLE} yet: nothing has been recorded.`}</Empty>}
      </AdminSection>
    </>
  );
}
