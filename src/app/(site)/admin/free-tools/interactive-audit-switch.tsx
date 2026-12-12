"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setInteractiveAudit } from "@/lib/admin/interactive-audit";

/**
 * Admin -> Free tools: the "Interactive audit" switch (Dec 12 ticket).
 * Off (the default): /audit is the classic free check. On: a live scan with
 * its real steps, then a report page per check with an overall dial, six
 * area scores, the top findings free and the rest locked behind sign-up or
 * a plan, and a share link.
 */
export function InteractiveAuditSwitch({ enabled, changed, freeFindings }: { enabled: boolean; changed: string; freeFindings: number }) {
  const router = useRouter();
  const id = useId();
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();

  function change(next: boolean) {
    setOn(next);
    start(async () => {
      const result = await setInteractiveAudit(next).catch(() => null);
      if (!result?.ok) {
        setOn(!next);
        toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
        return;
      }
      toast.success(next ? "Interactive audit is on" : "Interactive audit is off: /audit is the classic check");
      router.refresh();
    });
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Interactive audit
          </h2>
          <p className="text-sm text-muted-foreground">
            Off: /audit is the classic free check. On: a live scan showing its real steps, then a report page with an overall score, six area scores
            (Technical, On-page, Content, Speed, AI search, Local), the top {freeFindings} findings free and the rest locked behind sign-up (visitors)
            or a plan (Free accounts), &quot;Fix it with RepGet&quot; on every finding, and a share link (not indexed). Paid plans see everything and
            can print it as a PDF. Same crawl limits as the classic check. Speed shows &quot;not available yet&quot; until the PageSpeed key is wired.
          </p>
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={on} onCheckedChange={change} disabled={pending} aria-describedby={`${id}-heading`} />
          {on ? "On" : "Off"}
        </label>
      </div>
    </section>
  );
}
