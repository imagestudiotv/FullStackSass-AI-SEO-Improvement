"use client";

import { AlertTriangle, EyeOff, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { dismissFailedAnalysis, retryWebsiteAnalysis } from "@/lib/admin/failed-analysis-actions";

type Outcome = { ok: true } | { ok: false; error: string };

/** Runs one of the two actions with its toast and a refresh; shared by the list and the row menu. */
export function useFailedAnalysisActions() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  function run(websiteId: string, domain: string, kind: "retry" | "dismiss") {
    setBusy(`${kind}:${websiteId}`);
    start(async () => {
      const work: Promise<Outcome> = kind === "retry" ? retryWebsiteAnalysis(websiteId) : dismissFailedAnalysis(websiteId);
      const result = await work.catch(() => null);
      setBusy(null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(kind === "retry" ? `Analysis of ${domain} started again` : `Failed analysis of ${domain} dismissed`);
      router.refresh();
    });
  }

  return { run, pending, busy };
}

/**
 * The failed analyses still counted in the menu's badge (client, 2026-12-04:
 * clear the "1 website with a failed analysis" notice), each with Retry
 * analysis - the customer's own "Try again", billed to their workspace - and
 * Dismiss, which stops it counting until it fails again. Nothing when none.
 */
export function FailedAnalyses({ sites, more }: { sites: { id: string; domain: string; failedAt: string }[]; more: boolean }) {
  const id = useId();
  const { run, pending, busy } = useFailedAnalysisActions();
  if (sites.length === 0) return null;

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-xl border bg-card p-4 text-sm">
      <h2 id={`${id}-title`} className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-4 text-danger" aria-hidden="true" />
        Failed analyses
      </h2>
      <p className="mt-1 text-muted-foreground">
        Retry runs the site analysis again for the customer. Dismiss removes it from the menu&apos;s number and the overview without changing
        the website; it counts again if a later analysis fails.
      </p>
      <ul className="mt-3 divide-y rounded-lg border">
        {sites.map((site) => (
          <li key={site.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
            <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{site.domain}</span>
            <span className="text-xs text-muted-foreground">
              Failed {new Date(site.failedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC
            </span>
            <span className="flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => run(site.id, site.domain, "retry")}>
                <RotateCw className={busy === `retry:${site.id}` ? "animate-spin" : undefined} aria-hidden="true" />
                Retry analysis
                <span className="sr-only"> of {site.domain}</span>
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(site.id, site.domain, "dismiss")}>
                <EyeOff aria-hidden="true" />
                Dismiss
                <span className="sr-only"> the failed analysis of {site.domain}</span>
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {more ? <p className="mt-2 text-xs text-muted-foreground">The most recent shown; filter by Status: Failed for every one.</p> : null}
    </section>
  );
}
