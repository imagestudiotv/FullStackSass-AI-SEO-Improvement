"use client";

import { CheckCircle2, CircleAlert, Loader2, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CheckFinding, ChecksView } from "@/lib/articles/approval-policy";
import { formatDate } from "@/lib/i18n/format";
import { cn } from "@/lib/utils";

import { AdminSection } from "../../_ui/page";
import { AdminStatus, type StatusTone } from "../../_ui/status";

/** The same least length the server asks for (MIN_ACCEPT_REASON in lib/articles/approval-policy.ts). */
export const MIN_REASON = 10;

const STATUS: Record<CheckFinding["status"], { tone: StatusTone; label: string }> = {
  block: { tone: "danger", label: "Serious" },
  unavailable: { tone: "neutral", label: "No result" },
  warning: { tone: "warning", label: "To check" },
};

const checkedAt = (value: string) =>
  `${formatDate(new Date(value), "en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`;

/** Serious findings the administrator can accept: the page shows them, for exactly the text on it. */
export function acceptableBlocks(checks: ChecksView | null): number {
  return checks && !checks.stale ? checks.findings.filter((finding) => finding.status === "block").length : 0;
}

/**
 * What the automatic checks found in the article, the serious ones first, with
 * what to do about each (articles.assessment, lib/articles/approval-policy.ts).
 * Shown only for an article that has them. "Check again" is free: it uses no
 * AI and no article of the customer's plan.
 */
export function AutomaticChecks({
  checks,
  open,
  disabled,
  checking,
  accept,
  reason,
  onAccept,
  onReason,
  onCheckAgain,
}: {
  checks: ChecksView;
  /** The article waits for a decision: findings can be accepted. */
  open: boolean;
  disabled: boolean;
  checking: boolean;
  accept: boolean;
  reason: string;
  onAccept: (value: boolean) => void;
  onReason: (value: string) => void;
  onCheckAgain: () => void;
}) {
  const blocks = acceptableBlocks(checks);
  const reasonShort = accept && reason.trim().length < MIN_REASON;
  return (
    <AdminSection
      id="automatic-checks"
      title="Automatic checks"
      description={checks.assessedAt ? `Last run ${checkedAt(checks.assessedAt)}. The customer does not see this.` : "The customer does not see this."}
      actions={
        checks.verdict === "unreadable" ? null : (
          <Button type="button" variant="outline" disabled={disabled} onClick={onCheckAgain}>
            {checking ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="size-4" aria-hidden="true" />}
            Check again
          </Button>
        )
      }
    >
      <div className="space-y-4">
        {checks.verdict === "unreadable" ? (
          <Line tone="warning">The saved checks of this article could not be read. Read the whole article yourself before approving.</Line>
        ) : checks.stale ? (
          <Line tone="warning">The text changed after the checks, so they do not cover what you see here. Check again: it is free.</Line>
        ) : checks.verdict === "clear" ? (
          <Line tone="success">All automatic checks passed for this version.</Line>
        ) : null}
        {checks.missing.length > 0 ? (
          <Line tone="warning">No result for: {checks.missing.join(", ")}. Read these parts yourself before approving.</Line>
        ) : null}

        {checks.findings.length > 0 ? (
          <ul className="divide-y rounded-lg border">
            {checks.findings.map((finding, i) => (
              <li key={i} className="space-y-1 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <AdminStatus {...STATUS[finding.status]} />
                  <span className="font-medium">{finding.label}</span>
                  {finding.field ? <span className="text-xs text-muted-foreground">in: {finding.field}</span> : null}
                </div>
                <p className="wrap-anywhere">{finding.detail}</p>
                {finding.excerpt ? <blockquote className="border-l-2 pl-3 text-muted-foreground wrap-anywhere">{finding.excerpt}</blockquote> : null}
                <p className="text-xs text-muted-foreground">What to do: {finding.nextStep}</p>
              </li>
            ))}
          </ul>
        ) : null}

        {open && blocks > 0 ? (
          <div className="space-y-3 rounded-lg border border-danger/20 bg-danger-soft p-4 text-sm">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                checked={accept}
                disabled={disabled}
                onChange={(event) => onAccept(event.target.checked)}
              />
              <span>
                <span className="font-medium">Approve with {blocks === 1 ? "this serious finding" : `these ${blocks} serious findings`}</span>
                <span className="block text-xs text-muted-foreground">
                  Only when the finding is wrong, or the customer asked for it. Otherwise correct the text with Edit.
                </span>
              </span>
            </label>
            {accept ? (
              <div className="space-y-1.5">
                <Label htmlFor="accept-reason">Why is it acceptable?</Label>
                <Textarea
                  id="accept-reason"
                  className="min-h-16 bg-background"
                  value={reason}
                  maxLength={1000}
                  disabled={disabled}
                  aria-describedby="accept-reason-help"
                  onChange={(event) => onReason(event.target.value)}
                />
                <p id="accept-reason-help" className="text-xs text-muted-foreground">
                  {reasonShort ? `At least ${MIN_REASON} characters. ` : ""}Kept in the admin log with the approval.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </AdminSection>
  );
}

function Line({ tone, children }: { tone: "success" | "warning"; children: ReactNode }) {
  const Icon = tone === "success" ? CheckCircle2 : CircleAlert;
  return (
    <p
      role="status"
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
        tone === "success" ? "border-success/20 bg-success-soft text-success" : "border-warning/30 bg-warning-soft",
      )}
    >
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "warning" && "text-warning")} aria-hidden="true" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}
