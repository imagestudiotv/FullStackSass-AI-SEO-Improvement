"use client";

import { Building2, CalendarClock, CreditCard, ExternalLink, EyeOff, FileText, MoreHorizontal, RotateCw, Search, Trash2, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setIndexWithSpeedyIndex } from "@/lib/admin/indexing-override";

import { WriteAnywayDialog } from "../articles/write-anyway";
import { DailyLimitDialog } from "./daily-limit-dialog";
import { DeleteWebsiteDialog } from "./delete-website";
import { useFailedAnalysisActions } from "./failed-analyses";

/**
 * The row menu for one website: the related views first, deletion last and
 * apart, so the destructive item is never the one under the pointer by habit.
 */
export function WebsiteActions({
  websiteId,
  domain,
  url,
  articleCount,
  organizationId,
  organizationName,
  perDay,
  status,
  dismissed,
  speedyIndex,
  free,
}: {
  websiteId: string;
  domain: string;
  url: string;
  articleCount: number;
  organizationId: string;
  organizationName: string | null;
  /** Articles per day in force (lib/publishing/daily-cap.ts); null when there is no limit. */
  perDay: number | null;
  /** websites.status: a failed analysis offers Retry and Dismiss (client, 2026-12-04). */
  status: string;
  /** Its failure was dismissed already. */
  dismissed: boolean;
  /** "Index with SpeedyIndex" is on: sent to Google whatever its plan (lib/indexing/free-override.ts). */
  speedyIndex: boolean;
  /** On the Free plan: "Write anyway (today)" is offered (lib/admin/write-anyway.ts). */
  free: boolean;
}) {
  const router = useRouter();
  const [indexing, startIndexing] = useTransition();
  const toggleIndexing = () =>
    startIndexing(async () => {
      const result = await setIndexWithSpeedyIndex(websiteId, !speedyIndex);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const requeued = result.data.requeued ? ` - ${result.data.requeued} skipped article${result.data.requeued === 1 ? "" : "s"} queued again` : "";
      toast.success(result.data.on ? `${domain}: indexed with SpeedyIndex whatever its plan${requeued}` : `${domain}: indexed only with a paid plan again`);
      router.refresh();
    });
  const failure = useFailedAnalysisActions();
  const [deleting, setDeleting] = useState(false);
  const [limiting, setLimiting] = useState(false);
  const [forcing, setForcing] = useState(false);
  // Only a web address opens: the value is customer-entered.
  const external = /^https?:\/\//i.test(url) ? url : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${domain}`}>
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel>Go to</DropdownMenuLabel>
          {external ? (
            <DropdownMenuItem asChild>
              <a href={external} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />
                Open the site
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            {/* Articles has no website filter: the workspace filter plus the domain as the search. */}
            <Link href={`/admin/articles?org=${encodeURIComponent(organizationId)}&q=${encodeURIComponent(domain)}`}>
              <FileText aria-hidden="true" />
              Articles
              <span className="ml-auto pl-3 text-xs tabular-nums text-muted-foreground">{articleCount}</span>
            </Link>
          </DropdownMenuItem>
          {organizationName ? (
            <DropdownMenuItem asChild>
              <Link href={`/admin/organizations?q=${encodeURIComponent(organizationName)}`}>
                <Building2 aria-hidden="true" />
                Workspace
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href={`/admin/payments?org=${encodeURIComponent(organizationId)}`}>
              <CreditCard aria-hidden="true" />
              Workspace payments
            </Link>
          </DropdownMenuItem>
          {status === "failed" ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Failed analysis</DropdownMenuLabel>
              <DropdownMenuItem disabled={failure.pending} onSelect={() => failure.run(websiteId, domain, "retry")}>
                <RotateCw aria-hidden="true" />
                Retry analysis
              </DropdownMenuItem>
              {dismissed ? null : (
                <DropdownMenuItem disabled={failure.pending} onSelect={() => failure.run(websiteId, domain, "dismiss")}>
                  <EyeOff aria-hidden="true" />
                  Dismiss (stop counting it)
                </DropdownMenuItem>
              )}
            </>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setLimiting(true)}>
            <CalendarClock aria-hidden="true" />
            Articles per day…
            <span className="ml-auto pl-3 text-xs tabular-nums text-muted-foreground">{perDay ?? "No limit"}</span>
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={indexing}
            onSelect={toggleIndexing}
            title="Send this website's live articles to Google through SpeedyIndex even on the Free plan (about $0.10 per indexed article)"
          >
            <Search aria-hidden="true" />
            Index with SpeedyIndex
            <span className="ml-auto pl-3 text-xs text-muted-foreground">{speedyIndex ? "On" : "Off"}</span>
          </DropdownMenuItem>
          {free ? (
            <DropdownMenuItem
              onSelect={() => setForcing(true)}
              title="Extra AI budget for this Free website until midnight UTC, and its article that failed on the Free limit written again"
            >
              <Zap aria-hidden="true" />
              Write anyway (today)…
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
            <Trash2 aria-hidden="true" />
            Delete website…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Keyed by the limit, so reopening after a save starts from the value now in force. */}
      <DailyLimitDialog
        key={perDay ?? "none"}
        websiteId={websiteId}
        domain={domain}
        perDay={perDay}
        open={limiting}
        onClose={() => setLimiting(false)}
      />

      {free ? <WriteAnywayDialog websiteId={websiteId} open={forcing} onClose={() => setForcing(false)} /> : null}

      <DeleteWebsiteDialog
        websiteId={websiteId}
        domain={domain}
        articleCount={articleCount}
        organizationId={organizationId}
        organizationName={organizationName}
        open={deleting}
        onClose={() => setDeleting(false)}
      />
    </>
  );
}
