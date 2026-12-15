"use client";

import { ArrowRight, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";
import type { ImprovementsCopy } from "@/lib/i18n/dec12-s4";
import { format, plural } from "@/lib/i18n/format";
import type { ProofCopy } from "@/lib/i18n/improvement-proof";
import { dismissOpportunity, remindOpportunityLater } from "@/lib/opportunities/actions";
import { improvementsHref, type OpportunityView } from "@/lib/opportunities/shared";

import { ProofThumb } from "./proof-view";

/**
 * The dashboard's website improvement card (12 Dec ticket: "an eye-catching,
 * personalized dashboard notification that leads to the website improvement
 * part of the dashboard"): the biggest problem's proof (15 Dec: measured or
 * seen on their own website, no before/after), the headline, the problem in a
 * line, "See the improvement" into the in-app page, how many more were found,
 * and "Remind me later" / "Not interested", both stored on the server.
 */
type Props = {
  opportunity: OpportunityView;
  /** Other open problems found on this website. */
  more: number;
  domain: string;
  locale: Locale;
  copy: ImprovementsCopy;
  proofCopy: ProofCopy;
};

export function HeroCardView({ opportunity, more, domain, locale, copy, proofCopy }: Props) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, start] = useTransition();
  const c = copy.card;
  const href = improvementsHref(opportunity.websiteId, opportunity.id);

  function answer(action: () => Promise<{ ok: boolean; error?: string }>, done: string) {
    start(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error ?? c.error);
        return;
      }
      setHidden(true);
      toast.success(done);
      router.refresh();
    });
  }

  if (hidden) return null;

  return (
    <section
      data-opportunity-card
      aria-labelledby={`opportunity-${opportunity.id}`}
      className="relative overflow-hidden rounded-xl border border-orange-200 bg-gradient-to-br from-orange-50 via-card to-card shadow-sm dark:border-primary/30 dark:from-primary/10 dark:via-card"
    >
      <button
        type="button"
        // Closing is not a "no": it comes back in a week.
        onClick={() => answer(() => remindOpportunityLater(opportunity.id), c.remindedToast)}
        disabled={pending}
        aria-label={c.remind}
        title={c.remind}
        className="absolute top-3 right-3 z-10 grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
      <div className="flex flex-col gap-5 p-4 sm:p-5 md:flex-row md:items-center">
        {opportunity.proof || opportunity.proofPicture ? (
          <div className="w-full shrink-0 pr-8 md:w-80 md:pr-0">
            <ProofThumb opportunity={opportunity} domain={domain} copy={proofCopy} locale={locale} />
          </div>
        ) : null}
        <div className="min-w-0 flex-1 pr-6">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-primary uppercase">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {format(c.eyebrow, { domain })}
          </p>
          <h2 id={`opportunity-${opportunity.id}`} className="mt-1.5 text-lg leading-snug font-semibold text-foreground sm:text-xl">
            {opportunity.headline}
          </h2>
          <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{opportunity.problem}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button asChild size="lg" className="px-4">
              <Link href={href}>
                {c.cta}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
            <Button type="button" variant="ghost" size="lg" disabled={pending} onClick={() => answer(() => remindOpportunityLater(opportunity.id), c.remindedToast)}>
              {c.remind}
            </Button>
            <Button type="button" variant="link" size="lg" className="text-muted-foreground" disabled={pending} onClick={() => answer(() => dismissOpportunity(opportunity.id), c.dismissedToast)}>
              {c.dismiss}
            </Button>
          </div>
          {more > 0 ? (
            <Link href={improvementsHref(opportunity.websiteId)} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline" data-more-problems>
              {plural(proofCopy.moreFound, more)}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
