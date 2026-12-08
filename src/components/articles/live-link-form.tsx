"use client";

import { CircleCheck, CircleSlash, Link2, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fillLiveLink, type LiveLinkCopy } from "@/lib/i18n/live-link";
import { confirmPublishedLink } from "@/lib/indexing/live-link-actions";

type Outcome = { kind: "ok"; text: string } | { kind: "error"; text: string } | null;

/** What the customer is told once the article is known to be live. */
export function foundText(copy: LiveLinkCopy, found: { url: string; sendsToGoogle: boolean }): string {
  return `${fillLiveLink(copy.success, { url: found.url })} ${found.sendsToGoogle ? copy.successIndexing : copy.successNoIndexing}`;
}

/** The paste-the-link form (live-link.tsx): checks the address, then says what was found. */
export function LiveLinkForm({
  websiteId,
  articleId,
  domain,
  found,
  copy,
}: {
  websiteId: string;
  articleId: string;
  domain: string;
  /** Already known to be live (the daily check, or a link pasted before): only the answer is shown. */
  found: { url: string; sendsToGoogle: boolean } | null;
  copy: LiveLinkCopy;
}) {
  const router = useRouter();
  const inputId = useId();
  const messageId = useId();
  const [url, setUrl] = useState("");
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [pending, startTransition] = useTransition();

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setOutcome(null);
    startTransition(async () => {
      try {
        const result = await confirmPublishedLink(websiteId, articleId, url);
        if (result.ok) {
          setOutcome({ kind: "ok", text: foundText(copy, result.data) });
          router.refresh();
        } else {
          setOutcome({ kind: "error", text: fillLiveLink(copy.errors[result.error] ?? copy.errors.unavailable, { domain }) });
        }
      } catch {
        setOutcome({ kind: "error", text: copy.errors.unavailable });
      }
    });
  };

  if (found && outcome?.kind !== "ok") {
    return (
      <p role="status" className="mt-2 flex items-start gap-1.5 text-sm text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="[overflow-wrap:anywhere]">{foundText(copy, found)}</span>
      </p>
    );
  }

  return (
    <form className="mt-3" onSubmit={submit} noValidate>
      <Label htmlFor={inputId}>{copy.label}</Label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <Input
          id={inputId}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={copy.placeholder}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-invalid={outcome?.kind === "error" || undefined}
          aria-describedby={outcome ? messageId : undefined}
          disabled={pending || outcome?.kind === "ok"}
          className="sm:flex-1"
        />
        <Button type="submit" disabled={pending || !url.trim() || outcome?.kind === "ok"}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
          {pending ? copy.checking : copy.button}
        </Button>
      </div>
      {outcome ? (
        <p
          id={messageId}
          role={outcome.kind === "error" ? "alert" : "status"}
          className={
            outcome.kind === "ok"
              ? "mt-2 flex items-start gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"
              : "mt-2 flex items-start gap-1.5 text-sm text-destructive"
          }
        >
          {outcome.kind === "ok" ? (
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <CircleSlash className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <span className="[overflow-wrap:anywhere]">{outcome.text}</span>
        </p>
      ) : null}
    </form>
  );
}
