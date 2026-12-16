import { Network } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { offersReview, reviewCardFacts, REVIEWED_COOKIE } from "@/lib/club/funnel";
import { proState } from "@/lib/club/pro";
import type { Locale } from "@/lib/i18n/config";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";

/**
 * "Your Network profile" on the dashboard (client, 2026-12-08): after a paid
 * checkout the Network funnel ends here, so this card leads to the profile
 * review it skipped. Shown for a new website (lib/club/funnel.ts
 * offersReview) until the owner approves the profile there. The owner's
 * only; a failure hides it and never takes the dashboard down.
 */
export async function NetworkProfileCard({ websiteId, locale }: { websiteId: string; locale: Locale }) {
  let business = false;
  try {
    const facts = await reviewCardFacts(websiteId);
    const reviewed = (await cookies()).get(REVIEWED_COOKIE)?.value ?? null;
    if (!offersReview(facts, reviewed) || !facts?.profileId) return null;
    business = (await proState(facts.profileId)).business;
  } catch (error) {
    console.error("dashboard: network profile card failed", error);
    return null;
  }
  const t = networkFunnelCopy(locale).dashboard;
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Network className="size-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold">{t.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{business ? t.textBusiness : t.textFree}</p>
        </div>
      </div>
      <Button asChild size="sm" className="shrink-0">
        <Link href={`/onboarding/profile?site=${encodeURIComponent(websiteId)}`}>{t.cta}</Link>
      </Button>
    </section>
  );
}
