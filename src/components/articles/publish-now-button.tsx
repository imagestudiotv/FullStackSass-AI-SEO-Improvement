"use client";

import { Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n/format";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";
import { publishArticle } from "@/lib/publishing/actions";

/**
 * "Publish now" from the publishing centre (client, 2026-12-04): the dashboard
 * card and the Planned Articles day list. The same server action as the
 * article page's Publish (lib/publishing/actions.ts), so every gate - the
 * team's approval, the exact approved revision, a connection to publish to -
 * is checked there, not here. A refusal opens nothing silently: it says so
 * and offers the article page, where the reason is shown in full.
 */
export function PublishNowButton({
  websiteId,
  articleId,
  title,
  copy,
  size = "sm",
  className,
}: {
  websiteId: string;
  articleId: string;
  title: string;
  copy: PublishingCenterCopy;
  size?: "sm" | "default";
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const href = `/websites/${websiteId}/articles/${articleId}`;

  function publish() {
    if (pending) return;
    start(async () => {
      const result = await publishArticle(websiteId, articleId, "publish");
      if (!result.ok) {
        toast.error(copy.publishFailed, {
          description: result.error,
          action: { label: copy.preview, onClick: () => router.push(href) },
        });
        return;
      }
      if (result.data.queued) {
        toast.success(copy.queuedToast, { description: format(copy.queuedToastBody, { title }) });
      } else {
        toast.success(copy.publishedToast, { description: format(copy.publishedToastBody, { title }) });
      }
      router.refresh();
    });
  }

  return (
    <Button type="button" size={size} className={className} onClick={publish} disabled={pending} aria-busy={pending}>
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
      {pending ? copy.publishing : copy.publishNow}
    </Button>
  );
}
