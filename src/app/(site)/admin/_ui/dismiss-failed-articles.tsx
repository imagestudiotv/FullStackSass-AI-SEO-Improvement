"use client";

import { EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { FailedArticleScope } from "@/lib/admin/failed-articles";
import { dismissAllFailedArticles, dismissFailedArticle } from "@/lib/admin/failed-articles-actions";

/**
 * Clearing failed articles from the admin menu's badge and the overview
 * (client, 2026-12-12: Articles kept its "1" for a failed article). The
 * articles are not touched; a later failure counts again
 * (lib/admin/failed-articles.ts). As DismissFailedAnalyses does for websites.
 */

const BUTTON = "h-7 bg-background px-2.5 text-xs";

/**
 * Every open failure its line counts, at once: "recent" in the Articles
 * notice (the menu badge's 30 days), "all" on the overview's row.
 */
export function DismissFailedArticles({ count, scope }: { count: number; scope: FailedArticleScope }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (count <= 0) return null;

  function dismiss() {
    start(async () => {
      const result = await dismissAllFailedArticles(scope).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.count === 1 ? "Failed article dismissed" : `${result.count} failed articles dismissed`);
      router.refresh();
    });
  }

  return (
    <Button type="button" size="sm" variant="outline" className={BUTTON} disabled={pending} onClick={dismiss}>
      <EyeOff aria-hidden="true" />
      {count === 1 ? "Dismiss" : `Dismiss all ${count}`}
      <span className="sr-only">{count === 1 ? " the failed article" : " failed articles"}</span>
    </Button>
  );
}

/** One failed article, on its row in Admin -> Articles. */
export function DismissFailedArticle({ articleId, title }: { articleId: string; title: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function dismiss() {
    start(async () => {
      const result = await dismissFailedArticle(articleId).catch(() => null);
      if (!result) {
        toast.error("The server did not finish this. Try again.");
        return;
      }
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Failed article dismissed");
      router.refresh();
    });
  }

  return (
    <Button type="button" size="sm" variant="outline" className={`mt-1.5 ${BUTTON}`} disabled={pending} onClick={dismiss}>
      <EyeOff aria-hidden="true" />
      Dismiss
      <span className="sr-only">{` the failure of ${title}`}</span>
    </Button>
  );
}
