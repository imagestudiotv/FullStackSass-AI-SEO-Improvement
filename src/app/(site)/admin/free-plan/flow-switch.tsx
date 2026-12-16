"use client";

import { useRouter } from "next/navigation";
import { useId, useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { setFreeFlowEnabled } from "@/lib/admin/free-plan";
import {
  FREE_FLOW_MAX_ARTICLES,
  FREE_FLOW_PLANNED_TOPICS,
  LOCKED_BELL_DAILY_DAYS,
  LOCKED_EMAIL_EVERY,
  LOCKED_EMAIL_FAST_DAYS,
  LOCKED_EMAIL_STOP_DAYS,
  WAITING_REMINDER_DAYS,
} from "@/lib/plans/free-flow";

/**
 * Admin -> Free plan: the "Free 3-article flow" switch (Daniel, 12 Dec 2026,
 * lib/plans/free-flow.ts). Off by default; what it changes is spelled out
 * beside it, with the numbers the code uses.
 */
export function FreeFlowSwitch({ enabled, updatedBy, updatedAt }: { enabled: boolean; updatedBy: string | null; updatedAt: Date | null }) {
  const router = useRouter();
  const id = useId();
  const [pending, start] = useTransition();

  function toggle(next: boolean) {
    const question = next
      ? `Turn the Free 3-article flow ON? Free websites then get at most ${FREE_FLOW_MAX_ARTICLES} articles, each the day after the previous one is live, and the new Planned Articles page.`
      : "Turn the Free 3-article flow OFF? Free goes back to the 2-waiting hold and one article a week.";
    if (!window.confirm(question)) return;
    start(async () => {
      const result = await setFreeFlowEnabled(next).catch(() => null);
      if (!result?.ok) {
        toast.error(result?.error ?? "The server did not finish this. Try again.");
        return;
      }
      toast.success(next ? "Free 3-article flow is on" : "Free 3-article flow is off");
      router.refresh();
    });
  }

  return (
    <div className="space-y-3 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <Switch id={id} checked={enabled} onCheckedChange={toggle} disabled={pending} aria-labelledby={`${id}-label`} />
        <label id={`${id}-label`} htmlFor={id} className="text-sm font-medium">
          Free 3-article flow: {enabled ? "on" : "off"}
        </label>
        {updatedBy ? (
          <span className="text-xs text-muted-foreground">
            Last changed by {updatedBy}
            {updatedAt ? ` on ${updatedAt.toISOString().slice(0, 10)}` : ""}
          </span>
        ) : null}
      </div>
      <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
        <li>
          At most <strong>{FREE_FLOW_MAX_ARTICLES} articles</strong> per Free website in its lifetime (deleted ones count). Article 1 as today; each next one
          only when the previous one is live and went live before today (UTC). One unpublished article holds the sequence; late publishing continues it.
        </li>
        <li>
          The content plan holds about <strong>{FREE_FLOW_PLANNED_TOPICS} titles</strong> (one planning call): the first {FREE_FLOW_MAX_ARTICLES} are free, the
          rest show locked. The Free AI cost caps still apply.
        </li>
        <li>
          Live check every 3 hours for a waiting article (first 3 days), then daily to day 30: feeds, the blog index and the home page&apos;s newest links.
        </li>
        <li>
          While an article waits: emails and bell on days {WAITING_REMINDER_DAYS.join(", ")} (essential), counted from the team&apos;s approval. After the{" "}
          {FREE_FLOW_MAX_ARTICLES}rd article: a bell a day for {LOCKED_BELL_DAILY_DAYS} days with another topic each day, then weekly, and an unlock email every{" "}
          {LOCKED_EMAIL_EVERY} days for {LOCKED_EMAIL_FAST_DAYS} days, then weekly; both stop on day {LOCKED_EMAIL_STOP_DAYS}. At most one of these emails per website
          and day. Emails still need the lifecycle switch (Admin → Emails).
        </li>
        <li>
          For websites already on Free the days count from the moment the switch is turned on. The homepage, /pricing, /ai-blog-writer, /growth-plan, the
          onboarding and Billing say &quot;{FREE_FLOW_MAX_ARTICLES} articles in total&quot; from then, and go back when it is turned off.
        </li>
        <li>Also turns on the new Planned Articles page (Free and paid) and the &quot;Unlock the full power&quot; button for Free users. Trial and paid plans keep their pace.</li>
      </ul>
    </div>
  );
}
