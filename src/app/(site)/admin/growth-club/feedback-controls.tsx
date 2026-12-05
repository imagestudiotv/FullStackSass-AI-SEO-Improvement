"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { setClubFeedbackRemoved } from "@/lib/admin/growth-club-feedback";

/** Remove or restore reported profile feedback. */
export function FeedbackRemoveButton({ feedbackId, removed }: { feedbackId: string; removed: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant={removed ? "outline" : "destructive"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await setClubFeedbackRemoved(feedbackId, !removed).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
          router.refresh();
        })
      }
    >
      {removed ? "Restore" : "Remove"}
    </Button>
  );
}
