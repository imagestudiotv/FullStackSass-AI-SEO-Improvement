"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";

import { FeedbackForm } from "@/components/feedback-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FeedbackCopy } from "@/lib/feedback/copy";
import type { Locale } from "@/lib/i18n/config";
import type { SuggestCopy } from "@/lib/i18n/impact-suggest";
import { TEXT_MAX } from "@/lib/impact/config";
import { suggestPublicationAction } from "@/lib/impact/suggest-actions";

/**
 * The public report's two asks (Daniel, 23 December 2026), on the right of
 * its tabs: "Suggest a publication", which keeps a link for the campaign
 * team to review (lib/impact/suggest.ts), and "Send feedback", RepGet's own
 * feedback form, marked as coming from a report. A sample report has only
 * the second: its numbers are made up, so there is nobody to review a link.
 */
export function ReportAsks({ slug, sample, words, feedback, locale }: { slug: string; sample: boolean; words: SuggestCopy["report"]; feedback: FeedbackCopy; locale: Locale }) {
  return (
    <div className="asks">
      {sample ? null : <SuggestButton slug={slug} words={words} />}
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" className="ask">
            {words.feedback} <span aria-hidden="true">↗</span>
          </button>
        </DialogTrigger>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{words.feedbackTitle}</DialogTitle>
            <DialogDescription>{words.feedbackIntro}</DialogDescription>
          </DialogHeader>
          <FeedbackForm copy={feedback} locale={locale} source="impact" />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SuggestButton({ slug, words }: { slug: string; words: SuggestCopy["report"] }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  /** When the form appeared: set once it is on screen (a render must not read the clock). */
  const opened = useRef(0);
  useEffect(() => {
    if (open) opened.current = Date.now();
  }, [open, done]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    setError(null);
    start(async () => {
      const result = await suggestPublicationAction({ slug, url: text("url"), email: text("email"), trap: text("website"), elapsedMs: Date.now() - opened.current }).catch(() => ({ ok: false as const, code: "generic" as const }));
      if (result.ok) setDone(true);
      else setError(words.errors[result.code] ?? words.errors.generic);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setDone(false);
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <button type="button" className="ask hot">
          <span aria-hidden="true">＋</span> {words.suggest}
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{words.title}</DialogTitle>
          <DialogDescription>{words.intro}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status" className="text-sm">
              {words.thanks}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setDone(false)}>
                {words.another}
              </Button>
              <Button type="button" onClick={() => setOpen(false)}>
                {words.close}
              </Button>
            </div>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <div className="space-y-2">
              <Label htmlFor={`${id}-url`}>{words.link}</Label>
              <Input id={`${id}-url`} name="url" type="url" inputMode="url" placeholder="https://…" autoComplete="off" maxLength={TEXT_MAX.url} required aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-email`}>{words.email}</Label>
              <Input id={`${id}-email`} name="email" type="email" autoComplete="email" maxLength={254} aria-describedby={`${id}-email-hint`} />
              <p id={`${id}-email-hint`} className="text-xs text-muted-foreground">
                {words.emailHint}
              </p>
            </div>
            {/* Only a bot fills this in: people never see it. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor={`${id}-website`}>Website</label>
              <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            {error ? (
              <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? words.sending : words.submit}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
