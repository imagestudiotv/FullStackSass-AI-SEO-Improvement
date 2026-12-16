"use client";

import { RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { retryFirstPlan } from "@/lib/admin/first-plan-retry";

/**
 * "Try again" under a website whose first content plan gave up or was never
 * made (lib/admin/first-plan-retry.ts): one more research run, then its first
 * article follows as usual.
 */
export function RetryFirstPlanButton({ websiteId, domain }: { websiteId: string; domain: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const result = await retryFirstPlan(websiteId).catch(() => null);
      if (!result?.ok) {
        toast.error(result && !result.ok ? result.error : "The server did not finish this. Reload the page before you try again.");
        return;
      }
      toast.success(result.data.started ? `${domain}: its content plan is being made. This takes a few minutes.` : `${domain}: its research is already running.`);
      router.refresh();
    });

  return (
    <Button type="button" variant="outline" size="sm" className="mt-1 h-7 gap-1.5 text-xs" disabled={pending} onClick={run}>
      <RotateCw className="size-3.5" aria-hidden="true" />
      {pending ? "Starting…" : "Try again"}
      <span className="sr-only"> for {domain}</span>
    </Button>
  );
}
