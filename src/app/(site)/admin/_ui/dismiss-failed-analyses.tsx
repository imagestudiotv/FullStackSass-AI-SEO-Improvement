"use client";

import { EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { dismissAllFailedAnalyses } from "@/lib/admin/failed-analysis-actions";

/**
 * One click that clears the "websites with a failed analysis" notice (Daniel,
 * 2026-12-11: "Delete this error from the dashboard so the notification
 * disappears"): dismisses every open failure, the websites untouched. Sits in
 * the Websites page's notice and on the overview's row.
 */
export function DismissFailedAnalyses({ count }: { count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (count <= 0) return null;

  function dismiss() {
    start(async () => {
      const result = await dismissAllFailedAnalyses().catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.count === 1 ? "Failed analysis dismissed" : `${result.count} failed analyses dismissed`);
      router.refresh();
    });
  }

  return (
    <Button type="button" size="sm" variant="outline" className="h-7 bg-background px-2.5 text-xs" disabled={pending} onClick={dismiss}>
      <EyeOff aria-hidden="true" />
      {count === 1 ? "Dismiss" : `Dismiss all ${count}`}
      <span className="sr-only">{count === 1 ? " the failed analysis" : " failed analyses"}</span>
    </Button>
  );
}
