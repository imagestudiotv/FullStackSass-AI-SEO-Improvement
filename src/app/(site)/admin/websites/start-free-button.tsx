"use client";

import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { adminStartFree } from "@/lib/admin/start-free";

/**
 * "Start Free now" under a website whose owner has not confirmed the email
 * address (owner + Daniel, 2026-12-10): one press starts Free for it, then
 * its content plan and first article follow (lib/admin/start-free.ts).
 */
export function StartFreeButton({ websiteId, domain }: { websiteId: string; domain: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      const result = await adminStartFree(websiteId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.data.planning
          ? `${domain}: Free started. Its content plan is being made; the first article follows in about 10 minutes.`
          : `${domain}: Free started. Its content plan starts within 10 minutes.`,
      );
      router.refresh();
    });

  return (
    <Button type="button" variant="outline" size="sm" className="mt-1 h-7 gap-1.5 text-xs" disabled={pending} onClick={run}>
      <Play className="size-3.5" aria-hidden="true" />
      {pending ? "Starting Free…" : "Start Free now"}
      <span className="sr-only"> for {domain}</span>
    </Button>
  );
}
