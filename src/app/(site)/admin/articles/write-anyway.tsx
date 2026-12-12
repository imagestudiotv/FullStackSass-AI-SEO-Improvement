"use client";

import { Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { writeAnywayPreview, writeArticleAnyway, writeWebsiteAnyway, type WriteAnywayPreview } from "@/lib/admin/write-anyway";

import { DialogError, DialogNotes, Spinner } from "../organizations/dialog-fields";

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/**
 * "Write anyway" (Daniel, 12 Dec 2026; lib/admin/write-anyway.ts): extra AI
 * budget for one Free website for the rest of the UTC day, and its failed
 * article written again. Confirmed with this month's spend against the cap.
 *
 * `articleId` set: that article (Admin -> Articles). Unset: the website's
 * newest article that failed on a Free limit, if any (Admin -> Websites).
 */
export function WriteAnywayDialog({
  websiteId,
  articleId,
  open,
  onClose,
}: {
  websiteId: string;
  articleId?: string;
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<WriteAnywayPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [pending, startTransition] = useTransition();

  function close() {
    setPreview(null);
    setError(null);
    onClose();
  }

  // Read when it opens; close() clears what the last opening read.
  useEffect(() => {
    if (!open) return;
    startLoading(async () => {
      const result = await writeAnywayPreview(websiteId);
      if (result.ok) setPreview(result.data);
      else setError(result.error);
    });
  }, [open, websiteId]);

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = articleId ? await writeArticleAnyway(articleId) : await writeWebsiteAnyway(websiteId);
      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        router.refresh();
        return;
      }
      const domain = preview?.domain ?? "This website";
      toast.success(
        result.data.queued
          ? `${domain}: writing the article now (extra AI budget today up to ${usd(result.data.untilCents)})`
          : `${domain}: extra AI budget today up to ${usd(result.data.untilCents)} - no failed article to write again`,
      );
      close();
      router.refresh();
    });
  }

  const busy = loading || pending;

  return (
    <Dialog open={open} onOpenChange={(next) => (next || pending ? null : close())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">Write anyway{preview ? ` for ${preview.domain}` : ""}</DialogTitle>
          <DialogDescription>
            {articleId
              ? "Lets this Free website past its AI limit for the rest of today and writes this article again."
              : "Lets this Free website past its AI limit for the rest of today and writes its latest article that failed on the limit again."}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Reading this month&apos;s AI cost…
          </p>
        ) : preview ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
            <dt className="text-muted-foreground">AI cost this month</dt>
            <dd className="text-right font-medium tabular-nums">{usd(preview.monthCents)}</dd>
            <dt className="text-muted-foreground">Free monthly limit</dt>
            <dd className="text-right tabular-nums">{usd(preview.capCents)}</dd>
            <dt className="text-muted-foreground">Extra for today</dt>
            <dd className="text-right tabular-nums">+{usd(preview.extraCents)}</dd>
            <dt className="text-muted-foreground">New limit until midnight UTC</dt>
            <dd className="text-right font-medium tabular-nums">
              {usd(Math.max(preview.forcedUntilCents ?? 0, preview.monthCents + preview.extraCents))}
            </dd>
          </dl>
        ) : null}

        <DialogNotes>
          <li>Only this website. Every other Free website keeps its limit.</li>
          <li>Tomorrow (UTC) the normal Free limit applies again.</li>
          <li>The month&apos;s Free article allowance still counts.</li>
          {articleId ? null : <li>With no failed article, the extra budget lets today&apos;s scheduled article be written (14:00 UTC run).</li>}
          <li>Recorded in the admin log; the article is marked &quot;Forced by admin&quot;.</li>
        </DialogNotes>

        <DialogError message={error} />

        <DialogFooter className="gap-2">
          <Button type="button" variant="ghost" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button type="button" disabled={busy || !preview} onClick={confirm}>
            {pending ? <Spinner /> : <Zap className="size-4" aria-hidden="true" />}
            Write anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The small button under a failed article's reason in Admin -> Articles. */
export function WriteAnywayButton({ websiteId, articleId }: { websiteId: string; articleId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="xs" className="mt-1.5" onClick={() => setOpen(true)}>
        <Zap className="size-3.5" aria-hidden="true" />
        Write anyway
      </Button>
      <WriteAnywayDialog websiteId={websiteId} articleId={articleId} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
