"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setImpactPublic } from "@/lib/impact/admin";

/** RepGet Impact's public pages (Daniel, 19 Dec 2026): off by default, administrators only. */
export function ImpactSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();
  const toggle = (on: boolean) =>
    start(async () => {
      const result = await setImpactPublic(on).catch(() => null);
      if (!result) return void toast.error("The server did not finish this. Try again.");
      if (!result.ok) toast.error(result.error);
      else toast.success(result.data.enabled ? "Public Impact reports are open to everybody" : "Impact reports are only for administrators again");
      router.refresh();
    });
  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-xl border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 space-y-1">
          <h2 id={`${id}-heading`} className="font-medium">
            Public Impact reports
          </h2>
          <p className="text-sm text-muted-foreground">
            Off: /impact/... and /network/impact do not exist for visitors and members (404); administrators can open them. On: everybody can open the projects whose owner made them public. Private projects stay a 404 in both cases.
          </p>
          <p className="text-xs text-muted-foreground">{changed}</p>
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
          {enabled ? "On" : "Off"}
        </label>
      </div>
    </section>
  );
}
