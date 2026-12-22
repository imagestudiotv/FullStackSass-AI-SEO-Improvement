"use client";

import { AlertTriangle, CheckCircle2, Languages, Loader2, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { blogTranslationStatus, queueBlogTranslations, type BlogTranslationRow } from "@/lib/admin/blog";
import { BLOG_LOCALES, LANGUAGE_NAMES_EN } from "@/lib/blog/locale";
import type { TranslationJob } from "@/lib/blog/translation-jobs-state";

/** How often the panel asks again while a draft is queued or being written. */
const POLL_MS = 5_000;

/**
 * The English post's translations (Admin -> Blog -> a post -> Language).
 *
 * Each language without a translation has "Draft with AI" and "Draft manually"
 * (client, 22 Dec 2026). "Draft with AI" - for one language or, ticked, for
 * several at once with "Draft selected with AI" - runs in the background
 * (lib/blog/translation-jobs.ts): the administrator may leave the page, and
 * the row says Queued, Writing, then links the draft (or says why it
 * failed). "Draft manually" makes the draft from the English text at once
 * and opens it (the editor's own action, onManual).
 */
export function TranslationsPanel({
  postId,
  initialTranslations,
  initialJobs,
  unsaved,
  busy,
  manualLocale,
  onManual,
}: {
  postId: string;
  initialTranslations: BlogTranslationRow[];
  initialJobs: TranslationJob[];
  /** Unsaved changes in the editor: a translation is made from the saved post. */
  unsaved: boolean;
  /** The editor is saving or deleting. */
  busy: boolean;
  /** The language "Draft manually" is making, while it runs. */
  manualLocale: string | null;
  onManual: (locale: string) => void;
}) {
  const [translations, setTranslations] = useState(initialTranslations);
  const [jobs, setJobs] = useState(initialJobs);
  const [selected, setSelected] = useState<string[]>([]);
  const [queueing, startQueue] = useTransition();

  const others = BLOG_LOCALES.filter((option) => option !== "en");
  const translationOf = (locale: string) => translations.find((translation) => translation.locale === locale) ?? null;
  const jobOf = (locale: string) => jobs.find((job) => job.locale === locale) ?? null;
  const active = (locale: string) => {
    const status = jobOf(locale)?.status;
    return status === "queued" || status === "writing";
  };
  /** Languages that can still be drafted: no translation and no job running. */
  const open = others.filter((locale) => !translationOf(locale) && !active(locale));
  const working = others.some(active);
  const disabled = busy || unsaved || queueing;
  const chosen = open.filter((locale) => selected.includes(locale));
  const allChosen = open.length > 0 && chosen.length === open.length;

  // While anything is queued or being written, ask again every few seconds.
  useEffect(() => {
    if (!working) return;
    let stopped = false;
    const timer = setInterval(async () => {
      try {
        const result = await blogTranslationStatus(postId);
        if (stopped || !result.ok) return;
        setJobs(result.data.jobs);
        setTranslations(result.data.translations);
      } catch (error) {
        console.error("[admin/blog] reading the translation drafts failed", error);
      }
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [working, postId]);

  function queue(locales: string[]) {
    if (locales.length === 0) return;
    startQueue(async () => {
      try {
        const result = await queueBlogTranslations({ sourceId: postId, locales });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        setJobs(result.data.jobs);
        setSelected((current) => current.filter((locale) => !locales.includes(locale)));
        const { queued, skipped } = result.data;
        if (queued.length) {
          toast.success(
            queued.length === 1
              ? `${LANGUAGE_NAMES_EN[queued[0] as keyof typeof LANGUAGE_NAMES_EN]} draft started - it is written in the background, you can leave this page`
              : `${queued.length} drafts started - they are written in the background, you can leave this page`,
          );
        }
        if (skipped.length && !queued.length) toast.info("Nothing new to start: those languages already have a draft or one is being written.");
      } catch (error) {
        console.error("[admin/blog] starting the translation drafts failed", error);
        toast.error("Something went wrong. Try again.");
      }
    });
  }

  const toggle = (locale: string, on: boolean) => setSelected((current) => (on ? [...new Set([...current, locale])] : current.filter((one) => one !== locale)));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Translations</p>
        {open.length > 1 ? (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={allChosen}
              disabled={disabled}
              onChange={(event) => setSelected(event.target.checked ? open : [])}
            />
            Select all
          </label>
        ) : null}
      </div>
      <ul className="divide-y rounded-lg border">
        {others.map((option) => {
          const existing = translationOf(option);
          const job = jobOf(option);
          const name = LANGUAGE_NAMES_EN[option];
          return (
            <li key={option} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm" data-locale={option} data-state={existing ? "translated" : (job?.status ?? "none")}>
              {existing || active(option) ? (
                <span className="font-medium">{name}</span>
              ) : (
                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={selected.includes(option)}
                    disabled={disabled}
                    onChange={(event) => toggle(option, event.target.checked)}
                    aria-label={`Select ${name} to draft with AI`}
                  />
                  {name}
                </label>
              )}
              {existing ? (
                <Link href={`/admin/blog/${existing.id}`} className="inline-flex items-center gap-1 text-xs underline underline-offset-4">
                  {job?.status === "ready" && job.translationId === existing.id && existing.status !== "published" ? <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" /> : null}
                  {existing.status === "published" ? "Published" : "Draft"}
                  {existing.needsReview ? " · needs review" : ""}
                </Link>
              ) : active(option) ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
                  <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  {job?.status === "writing" ? "Writing with AI…" : "Queued…"}
                </span>
              ) : (
                <span className="flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="outline" disabled={disabled || manualLocale !== null} onClick={() => queue([option])}>
                    <Languages aria-hidden="true" />
                    Draft with AI
                  </Button>
                  {/* Client, 22 Dec 2026: "Draft manually" - the English text as a starting point, to translate and edit by hand. */}
                  <Button type="button" size="sm" variant="ghost" disabled={disabled || manualLocale !== null} onClick={() => onManual(option)}>
                    {manualLocale === option ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Pencil aria-hidden="true" />}
                    Draft manually
                  </Button>
                </span>
              )}
              {!existing && job?.status === "failed" ? (
                <p className="flex w-full items-start gap-1.5 text-xs text-destructive" role="alert">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>{job.error}</span>
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {open.length > 0 ? (
        <Button type="button" size="sm" className="w-full" disabled={disabled || manualLocale !== null || chosen.length === 0} onClick={() => queue(chosen)}>
          {queueing ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Languages aria-hidden="true" />}
          {chosen.length > 0 ? `Draft selected with AI (${chosen.length})` : "Draft selected with AI"}
        </Button>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {unsaved
          ? "Save your changes first: a translation is made from the saved post."
          : "“Draft with AI” translates and adapts the saved post in the background (a minute or two for a long one): tick several languages and choose “Draft selected with AI” to start them together, then leave the page if you like. “Draft manually” makes the draft from the English text and opens it, for you to translate and edit by hand. Either way it starts as a draft that needs a native speaker's review."}
      </p>
    </div>
  );
}
