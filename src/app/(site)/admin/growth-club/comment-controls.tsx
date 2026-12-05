"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { setClubCommentRemoved } from "@/lib/admin/growth-club-comments";

/** Remove or restore a reported Network comment (wave 2). */
export function CommentRemoveButton({ commentId, removed }: { commentId: string; removed: boolean }) {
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
          const result = await setClubCommentRemoved(commentId, !removed).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
          router.refresh();
        })
      }
    >
      {removed ? "Restore" : "Remove"}
    </Button>
  );
}
