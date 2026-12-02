"use client";

import { Loader2, MessageCircleQuestion } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Messages } from "@/lib/i18n/messages";
import { answerBusinessQuestions, skipBusinessQuestions } from "@/lib/quality/questions-actions";

/**
 * The two short, optional questions (lib/quality/questions.ts), shown on the
 * dashboard after sign-up when the site analysis could not tell what the
 * business sells or where its customers are. Only the unknown ones are
 * asked. Answering or skipping starts the first content plan straight away.
 */
export function BusinessQuestions({
  websiteId,
  open,
  t,
  lead,
  onDone,
}: {
  websiteId: string;
  open: { sells: boolean; where: boolean };
  t: Messages["app"]["quality"];
  /** A line in place of the help text (the plan step's, components/onboarding/onboarding-questions.tsx). */
  lead?: string;
  /** Called after an answer or a skip was saved; the dashboard refreshes instead. */
  onDone?: () => void;
}) {
  const router = useRouter();
  const [sells, setSells] = useState("");
  const [where, setWhere] = useState("");
  const [busy, setBusy] = useState<"answer" | "skip" | null>(null);

  async function finish(kind: "answer" | "skip") {
    setBusy(kind);
    const result = kind === "answer" ? await answerBusinessQuestions(websiteId, { sells, where }) : await skipBusinessQuestions(websiteId);
    setBusy(null);
    if (!result.ok) {
      toast.error(t.failed);
      return;
    }
    if (kind === "answer") toast.success(t.questionsThanks);
    if (onDone) onDone();
    else router.refresh();
  }

  return (
    <section className="rounded-xl border border-primary/30 bg-primary/5 p-4">
      <div className="flex items-start gap-3">
        <MessageCircleQuestion className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{t.questionsTitle}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{lead ?? t.questionsHelp}</p>
          <form
            className="mt-4 grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void finish("answer");
            }}
          >
            {open.sells ? (
              <div className="space-y-1.5">
                <label htmlFor="quality-sells" className="text-sm font-medium">
                  {t.sellsLabel}
                </label>
                <Input id="quality-sells" value={sells} maxLength={120} placeholder={t.sellsPlaceholder} onChange={(e) => setSells(e.target.value)} />
              </div>
            ) : null}
            {open.where ? (
              <div className="space-y-1.5">
                <label htmlFor="quality-where" className="text-sm font-medium">
                  {t.whereLabel}
                </label>
                <Input id="quality-where" value={where} maxLength={120} placeholder={t.wherePlaceholder} onChange={(e) => setWhere(e.target.value)} />
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={busy !== null || (!sells.trim() && !where.trim())}>
                {busy === "answer" ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                {t.questionsSubmit}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={busy !== null} onClick={() => void finish("skip")}>
                {busy === "skip" ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                {t.questionsSkip}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
