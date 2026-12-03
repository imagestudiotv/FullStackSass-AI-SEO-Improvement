"use client";

import { useEffect, useState } from "react";

import { BusinessQuestions } from "@/components/dashboard/business-questions";
import type { Messages } from "@/lib/i18n/messages";
import { signUpQuestionsState } from "@/lib/quality/questions-actions";

/** How often the plan step asks whether the analysis has finished. */
const POLL_MS = 4000;
/** Asked for this long at most: an analysis takes about a minute; after this the dashboard asks instead. */
const POLL_FOR_MS = 4 * 60 * 1000;

/**
 * The two short questions at sign-up (owner, 2026-12-02: asked BEFORE the
 * first article, without making it wait). The website is added, the plan step
 * opens and the analysis runs meanwhile; when it finishes and could not tell
 * what the business sells or where its customers are, the questions appear
 * here, above the plans. Answering or skipping starts the first content plan
 * at once; unanswered, it starts by itself after a few minutes
 * (lib/quality/questions.ts QUESTIONS_WAIT_MS).
 *
 * Nothing shows while the analysis runs, nor when there is nothing to ask:
 * the plan step stays the plan step. The dashboard shows the same questions
 * to whoever went past this page.
 */
export function OnboardingQuestions({ websiteId, t, lead }: { websiteId: string; t: Messages["app"]["quality"]; lead: string }) {
  const [open, setOpen] = useState<{ sells: boolean; where: boolean } | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const until = Date.now() + POLL_FOR_MS;
    async function check() {
      const result = await signUpQuestionsState(websiteId).catch(() => null);
      if (stopped) return;
      if (result?.state === "ask") setOpen(result.open);
      else if (result?.state === "done") return;
      else if (Date.now() < until) timer = setTimeout(check, POLL_MS);
    }
    void check();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [websiteId]);

  if (!open || done) return null;
  return (
    <div className="mb-6">
      <BusinessQuestions websiteId={websiteId} open={open} t={t} lead={lead} onDone={() => setDone(true)} />
    </div>
  );
}
