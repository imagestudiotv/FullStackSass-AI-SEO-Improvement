"use client";

import { ChevronDown, Link2, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
// Type-only: erased at compile time, so the server modules never reach the browser.
import type { RankedCandidate } from "@/lib/backlinks/v2/rank";
import type { ReviewMatching } from "@/lib/backlinks/v2/review";
import { ELIGIBILITY_TEXT } from "@/lib/backlinks/v2/quality";
import { BLOCK_TEXT } from "@/lib/backlinks/v2/rules";
import { partChips } from "@/lib/backlinks/v2/weights";
import { cn } from "@/lib/utils";

import { AdminSection } from "../../_ui/page";
import { AdminStatus } from "../../_ui/status";
import { RecomputeOneButton } from "../operations/matching-v2-form";

/**
 * Backlink matching v2 on the review page: the partner websites RANKED for
 * this article (best first; blocked ones after, with why), each with its
 * score breakdown, "why it fits" and the suggested target page, anchor words
 * and paragraph - and a one-click "Place link" that places exactly that
 * through the existing place-link path. With an edit open the page saves it
 * first ("Save and place link"), and the server recomputes the suggestion on
 * the saved text.
 */

const KIND_LABEL = { branded: "branded", partial: "partial match", exact: "exact match", natural: "natural phrase" } as const;
/** Listed before "Show all". */
const FIRST_SHOWN = 6;

function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

function scoreTone(score: number): string {
  return score >= 70 ? "bg-success-soft text-success border-success/20" : score >= 45 ? "bg-info-soft text-info border-info/20" : "bg-muted text-muted-foreground border-border";
}

/** The removed link this page was opened to replace (from the replacement queue). */
export type Replacing = { placementId: string; beneficiaryWebsiteId: string; beneficiaryDomain: string; targetUrl: string };

export function RankedCandidates({
  matching,
  hostWebsiteId,
  disabled,
  placingId,
  edited,
  replacing = null,
  onPlace,
}: {
  matching: ReviewMatching;
  hostWebsiteId: string;
  /** Another action is running, or the article cannot take links. */
  disabled: boolean;
  /** The candidate being placed now, for its spinner. */
  placingId: string | null;
  /** An edit with changes is open: the button saves it first. */
  edited: boolean;
  replacing?: Replacing | null;
  onPlace: (websiteId: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const { host, ranked } = matching;
  const shown = showAll ? ranked : ranked.slice(0, FIRST_SHOWN);
  const ready = ranked.filter((c) => c.blocks.length === 0 && c.suggestion).length;

  return (
    <AdminSection
      title="Best partner matches"
      description={`Backlink matching v2: ranked by topic (35%), editorial quality (25%), site quality (15%), language (10%), placement fit (10%) and reliability (5%). ${matching.partnerLinks}/${matching.maxPartnerLinks} partner links in this article · this website gave ${host.hostedThisMonth}/${host.cap} this month · ${matching.credits} credits per link.`}
      actions={<AdminStatus tone={ready > 0 ? "info" : "neutral"} icon={Sparkles} label={`${ready} ready`} />}
      bodyClassName="p-0"
    >
      {replacing ? (
        <p role="status" className="m-4 mb-0 rounded-md border border-info/20 bg-info-soft px-3 py-2 text-xs text-info [overflow-wrap:anywhere]">
          Replacing the removed link to {replacing.beneficiaryDomain} ({replacing.targetUrl}). A link placed for {replacing.beneficiaryDomain} from
          this list marks that old link replaced.
        </p>
      ) : null}
      {!host.profiled || !host.eligible ? (
        <div className="m-4 mb-0 space-y-2 rounded-md border border-warning/25 bg-warning-soft px-3 py-2 text-xs text-warning">
          <p className="font-medium">{host.profiled ? "This website cannot host v2 links yet:" : "This website has no v2 profile yet."}</p>
          {host.reasons.length ? (
            <ul className="list-disc pl-4">
              {host.reasons.map((reason) => (
                <li key={reason}>{ELIGIBILITY_TEXT[reason]}</li>
              ))}
            </ul>
          ) : null}
          <RecomputeOneButton websiteId={hostWebsiteId} />
        </div>
      ) : null}
      {ranked.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted-foreground">No partner website can receive a link from this article.</p>
      ) : (
        <ol className="divide-y" aria-label="Partner websites, best match first">
          {shown.map((candidate, index) => (
            <CandidateRow
              key={candidate.websiteId}
              rank={index + 1}
              candidate={candidate}
              disabled={disabled}
              placing={placingId === candidate.websiteId}
              edited={edited}
              onPlace={() => onPlace(candidate.websiteId)}
            />
          ))}
        </ol>
      )}
      {ranked.length > FIRST_SHOWN ? (
        <div className="border-t px-5 py-3">
          <Button type="button" variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", showAll && "rotate-180")} aria-hidden="true" />
            {showAll ? "Show the best only" : `Show all ${ranked.length}`}
          </Button>
        </div>
      ) : null}
    </AdminSection>
  );
}

function CandidateRow({
  rank,
  candidate,
  disabled,
  placing,
  edited,
  onPlace,
}: {
  rank: number;
  candidate: RankedCandidate;
  disabled: boolean;
  placing: boolean;
  edited: boolean;
  onPlace: () => void;
}) {
  const blocked = candidate.blocks.length > 0;
  const suggestion = candidate.suggestion;
  const describedBy = `match-${candidate.websiteId}`;
  return (
    <li className={cn("space-y-2 px-5 py-4", blocked && "bg-muted/30")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="tabular-nums text-muted-foreground">{rank}.</span>
            <span className="[overflow-wrap:anywhere]">{candidate.domain}</span>
          </p>
        </div>
        <span className={cn("rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums", scoreTone(candidate.score))} title="Match score out of 100">
          {candidate.score}
        </span>
      </div>

      <ul className="flex flex-wrap gap-1" aria-label="Score breakdown">
        {partChips(candidate.parts).map((chip) => (
          <li key={chip.key} className="rounded border bg-background px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground" title={`${chip.label}: ${chip.value}/100, weight ${chip.weight}%`}>
            {chip.label} <span className="font-medium text-foreground">{chip.value}</span>
          </li>
        ))}
      </ul>

      {candidate.why.length ? (
        <ul className="flex flex-wrap gap-1" aria-label="Why it fits">
          {candidate.why.map((reason) => (
            <li key={reason} className="rounded-full bg-primary/5 px-2 py-0.5 text-[11px] text-primary [overflow-wrap:anywhere]">
              {reason}
            </li>
          ))}
        </ul>
      ) : null}

      {blocked ? (
        <ul id={describedBy} className="space-y-0.5 text-xs text-warning">
          {candidate.blocks.map((block) => (
            <li key={block}>
              {BLOCK_TEXT[block]}
              {block === "target_ineligible" && candidate.eligibilityReasons.length
                ? `: ${candidate.eligibilityReasons.map((reason) => ELIGIBILITY_TEXT[reason].toLowerCase()).join("; ")}`
                : ""}
            </li>
          ))}
        </ul>
      ) : suggestion ? (
        <div id={describedBy} className="space-y-1 rounded-md bg-muted/50 px-3 py-2 text-xs">
          <p className="[overflow-wrap:anywhere]">
            <span className="text-muted-foreground">Link to </span>
            <span className="font-mono">{pathOf(suggestion.targetUrl)}</span>
          </p>
          <p className="[overflow-wrap:anywhere]">
            <span className="text-muted-foreground">On </span>&ldquo;{suggestion.anchor}&rdquo;
            <span className="text-muted-foreground"> ({KIND_LABEL[suggestion.anchorKind]}), paragraph {suggestion.paragraphIndex + 1}</span>
          </p>
          <p className="line-clamp-2 text-muted-foreground [overflow-wrap:anywhere]">{suggestion.excerpt}</p>
        </div>
      ) : null}

      {!blocked && suggestion ? (
        <Button type="button" size="sm" variant="outline" disabled={disabled} aria-describedby={describedBy} onClick={onPlace}>
          {placing ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
          {edited ? "Save and place link" : "Place link"}
        </Button>
      ) : null}
    </li>
  );
}
