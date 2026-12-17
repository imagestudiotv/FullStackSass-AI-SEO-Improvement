"use client";

import { Globe, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { markArticlePublished, undoMarkPublished } from "@/lib/admin/mark-published";

import { DialogError, DialogNotes, Spinner } from "../organizations/dialog-fields";

type ArticleRef = { articleId: string; title: string; domain: string };

/**
 * "Mark as published" (lib/admin/mark-published.ts): the address an
 * administrator found the article at. RepGet checks the page; when it cannot
 * read it, or does not recognise the article on it, the dialog asks whether
 * the administrator has looked at the page and confirms it.
 */
export function MarkPublishedForm({ article, pending, refusal, onSubmit, onCancel }: {
  article: ArticleRef;
  pending: boolean;
  refusal: { error: string; canConfirm: boolean; url: string } | null;
  onSubmit: (url: string, confirmedByHand: boolean) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [url, setUrl] = useState(refusal?.url ?? "");
  const [seen, setSeen] = useState(false);
  // The question belongs to the address that was checked: another address is checked again first.
  const byHand = Boolean(refusal?.canConfirm) && refusal?.url === url.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(url.trim(), byHand && seen);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-url`}>Address of the article</Label>
        <Input
          id={`${id}-url`}
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={`https://${article.domain}/the-article/`}
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setSeen(false);
          }}
          disabled={pending}
          required
          autoFocus
        />
      </div>
      <DialogError message={refusal?.error ?? null} />
      {byHand ? (
        <div className="grid gap-3 rounded-lg border border-warning/40 bg-warning-soft p-3 text-sm">
          <p>
            <strong>RepGet has not confirmed this page.</strong> If you confirm it yourself, the article counts as published, uses one of the customer&apos;s published articles, and may be sent to
            Google. Open the address first.
          </p>
          <label className="flex items-start gap-2 font-medium">
            <input type="checkbox" checked={seen} onChange={(event) => setSeen(event.target.checked)} disabled={pending} className="mt-0.5 size-4 shrink-0 accent-primary" />
            I opened this page and this article is published on it
          </label>
        </div>
      ) : null}
      <DialogNotes>
        <li>The address must be on {article.domain}.</li>
        <li>The article then counts as published, as when the customer pastes the link. You can undo it.</li>
      </DialogNotes>
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || !url.trim() || (byHand && !seen)}>
          {pending ? <Spinner /> : null}
          {pending ? "Checking the page…" : byHand ? "Confirm by hand" : "Check and mark as published"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function MarkPublishedButton({ article, size = "xs" }: { article: ArticleRef; size?: "xs" | "sm" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<{ error: string; canConfirm: boolean; url: string } | null>(null);
  const [pending, start] = useTransition();

  function close() {
    setOpen(false);
    setRefusal(null);
  }

  function submit(url: string, confirmedByHand: boolean) {
    start(async () => {
      const result = await markArticlePublished({ articleId: article.articleId, url, confirmedByHand }).catch(() => null);
      if (!result) {
        setRefusal({ error: "The server did not answer. Reload the page to see whether it was marked.", canConfirm: false, url });
        return;
      }
      if (!result.ok) {
        setRefusal({ error: result.error, canConfirm: result.canConfirm, url });
        return;
      }
      toast.success("Marked as published", { description: result.data.url });
      close();
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="outline" size={size} className={size === "xs" ? "mt-1.5" : undefined} onClick={() => setOpen(true)} aria-label={`Mark as published: ${article.title}`}>
        <Globe className="size-3.5" aria-hidden="true" />
        Mark as published
      </Button>
      <Dialog open={open} onOpenChange={(next) => (next || pending ? null : close())}>
        <DialogContent className="sm:max-w-lg" showCloseButton={!pending}>
          <DialogHeader>
            <DialogTitle>Mark as published</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              For “{article.title}”, when you found it published on {article.domain}. RepGet opens the page and checks that it is this article.
            </DialogDescription>
          </DialogHeader>
          <MarkPublishedForm article={article} pending={pending} refusal={refusal} onSubmit={submit} onCancel={close} />
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Undo for a mark made here, while nothing newer was recorded for the article. */
export function UndoMarkPublishedButton({ articleId, title, size = "xs" }: { articleId: string; title: string; size?: "xs" | "sm" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function undo() {
    start(async () => {
      const result = await undoMarkPublished(articleId).catch(() => null);
      if (!result?.ok) toast.error(result?.error ?? "The server did not finish this. Try again.");
      else toast.success("Undone: the article is as it was before");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant="ghost" size={size} className={size === "xs" ? "mt-1" : undefined} onClick={() => setOpen(true)} aria-label={`Undo “marked as published”: ${title}`}>
        <RotateCcw className="size-3.5" aria-hidden="true" />
        Undo “marked as published”
      </Button>
      <Dialog open={open} onOpenChange={(next) => (pending ? null : setOpen(next))}>
        <DialogContent className="sm:max-w-md" showCloseButton={!pending}>
          <DialogHeader>
            <DialogTitle>Undo “marked as published”?</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              “{title}” goes back to what it was before. If it really is on the website, RepGet&apos;s daily check may find it and mark it as published again.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="button" onClick={undo} disabled={pending}>
              {pending ? <Spinner /> : null}
              Undo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
