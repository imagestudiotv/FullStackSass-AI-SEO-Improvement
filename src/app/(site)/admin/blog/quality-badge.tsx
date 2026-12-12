import { RULE_LABELS, type QualityCheck } from "@/lib/blog/writer-v2/quality-check";
import { cn } from "@/lib/utils";

import { AdminStatus } from "../_ui/status";

/**
 * The new blog writer's quality check on a post (lib/blog/writer-v2/
 * quality-check.ts; Daniel, 2026-12-12): a small badge, and the reasons
 * under it when it failed. In Admin -> Blog's list, on a post's editor, and
 * on the rewrite page. Administrators only; readers never see it.
 */
export function QualityBadge({ quality, className }: { quality: QualityCheck; className?: string }) {
  const rewritten = quality.firstPass && !quality.firstPass.passed;
  const words = `${quality.metrics.words.toLocaleString("en-US")} words${quality.metrics.target ? ` (target ${quality.metrics.target.toLocaleString("en-US")})` : ""}`;
  if (quality.passed) {
    return (
      <AdminStatus
        tone="success"
        label={rewritten ? "Quality check passed after one fix" : "Quality check passed"}
        title={`${words}, ${quality.metrics.h2} sections, ${quality.metrics.faqs} FAQs`}
        className={className}
      />
    );
  }
  const count = quality.issues.length;
  return (
    <details className={cn("group inline-block max-w-full align-middle text-xs", className)}>
      <summary className="cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
        <AdminStatus tone="warning" label={`Quality check: ${count} issue${count === 1 ? "" : "s"}`} title="Show what the check found" />
      </summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
        {quality.issues.map((issue) => (
          <li key={`${issue.rule}:${issue.message}`}>
            <span className="font-medium text-foreground">{RULE_LABELS[issue.rule]}:</span> {issue.message}
          </li>
        ))}
        <li className="list-none pt-0.5">
          {words}, {quality.metrics.h2} sections, {quality.metrics.faqs} FAQs{rewritten ? ". Already rewritten once; saved as a draft for you." : "."}
        </li>
      </ul>
    </details>
  );
}
