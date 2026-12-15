"use client";

import { ArrowRight, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { ImprovementsCopy } from "@/lib/i18n/dec12-s4";
import { format } from "@/lib/i18n/format";
import { dismissOpportunity, remindOpportunityLater } from "@/lib/opportunities/actions";
import { improvementsHref, MOBILE_KINDS, picturePair, type OpportunityView } from "@/lib/opportunities/shared";

/**
 * The dashboard's website improvement card (12 Dec ticket: "an eye-catching,
 * personalized dashboard notification that leads to the website improvement
 * part of the dashboard"): the before/after thumbnail, the headline, the
 * problem in a line, "See the improvement" into the in-app page, and "Remind
 * me later" / "Not interested", both stored on the server.
 */
export function HeroCardView({ opportunity, domain, copy }: { opportunity: OpportunityView; domain: string; copy: ImprovementsCopy }) {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, start] = useTransition();
  const c = copy.card;
  const mobile = MOBILE_KINDS.includes(opportunity.kind);
  // The finding's own device's pair: a phone finding shows its phone pictures, a desktop one its desktop pictures.
  const { before, after } = picturePair(opportunity, mobile ? "mobile" : "desktop");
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
        {before || after ? (
          <Link href={href} className="group relative block shrink-0 overflow-hidden rounded-lg border bg-muted md:w-80" aria-hidden="true" tabIndex={-1}>
            <div className="grid grid-cols-2" style={{ aspectRatio: mobile ? "4 / 3" : "16 / 9" }}>
              {[before, after].map((src, index) => (
                <div key={index} className="relative overflow-hidden border-r last:border-r-0">
                  {src ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture
                    <img src={src} alt="" className="size-full object-cover object-top transition-transform duration-300 group-hover:scale-105" />
                  ) : (
                    <div className="size-full bg-gradient-to-br from-primary/20 to-primary/5" />
                  )}
                  <span className={index === 0 ? "absolute bottom-2 left-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white" : "absolute bottom-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground"}>
                    {index === 0 ? c.before : c.after}
                  </span>
                </div>
              ))}
            </div>
          </Link>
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
        </div>
      </div>
    </section>
  );
}
