"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { setClubCollectionRemoved } from "@/lib/admin/growth-club-collections";

/** Remove or restore a member's business collection. */
export function CollectionRemoveButton({ collectionId, removed }: { collectionId: string; removed: boolean }) {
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
          const result = await setClubCollectionRemoved(collectionId, !removed).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : "The server did not finish this. Try again.");
          router.refresh();
        })
      }
    >
      {removed ? "Restore" : "Remove"}
    </Button>
  );
}
