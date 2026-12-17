"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setDailyVideoIdeas } from "@/lib/admin/daily-video-ideas";

/** "Daily video ideas" (lib/video/daily-ideas.ts), off until turned on here. */
export function DailyIdeasSwitch({ enabled, changed }: { enabled: boolean; changed: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const id = useId();

  function toggle(on: boolean) {
    start(async () => {
      const result = await setDailyVideoIdeas(on).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) toast.error(result.error);
      else toast.success(`Daily video ideas: ${result.data.enabled ? "on" : "off"}`);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
      <div className="min-w-0 space-y-1">
        <h3 id={`${id}-heading`} className="font-medium">
          Daily video ideas
        </h3>
        <p className="text-sm text-muted-foreground">
          When on, RepGet writes 20 video ideas at 06:00 UTC every day for each website that has used videos (one AI call or more per website). Off, nothing is written by itself.
          Customers can still open Social Content, ask for ideas and make videos either way.
        </p>
        <p className="text-xs text-muted-foreground">{changed}</p>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <Switch checked={enabled} onCheckedChange={toggle} disabled={pending} aria-describedby={`${id}-heading`} />
        {enabled ? "On" : "Off"}
      </label>
    </div>
  );
}
