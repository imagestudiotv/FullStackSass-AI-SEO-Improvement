import "server-only";

import { Hourglass } from "lucide-react";
import Link from "next/link";

import type { Locale } from "@/lib/i18n/config";
import { format, formatDate } from "@/lib/i18n/format";
import { POINTS_COPY } from "@/lib/i18n/network-points";
import { endsSoon } from "@/lib/plans/grant-rules";
import { activeGrant } from "@/lib/plans/grants";
import { pointsEnabled } from "@/lib/points/switch";

/**
 * "Your free Grow ends on ..." over the dashboard's pages, from two days
 * before the end (docs/points.md). Read from the period itself on every
 * page, so it needs no job; the Network's bell has the same once
 * (lib/points/reminders.ts). A period an administrator gave is told too,
 * also while points are off.
 */
export async function GrowPeriodNotice({ websiteId, domain, locale }: { websiteId: string; domain: string; locale: Locale }) {
  const now = new Date();
  const grant = await activeGrant(websiteId, undefined, now).catch((error: unknown) => {
    console.error("[points] the free period could not be read", error);
    return null;
  });
  if (!grant || !endsSoon(grant.endsAt, now)) return null;
  const copy = POINTS_COPY[locale].ending;
  return (
    <aside className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-primary/30 bg-card px-4 py-3 text-sm" data-grow-ending>
      <Hourglass className="size-5 shrink-0 text-primary max-sm:hidden" aria-hidden="true" />
      <p className="min-w-60 flex-1">
        <b className="font-semibold">{format(copy.title, { domain, date: formatDate(grant.endsAt, locale, { day: "numeric", month: "long", timeZone: "UTC" }) })}</b>{" "}
        <span className="text-muted-foreground">{copy.body}</span>
      </p>
      <span className="flex flex-wrap gap-x-5 gap-y-1">
        <Link href={`/onboarding/plan?site=${encodeURIComponent(websiteId)}&plan=grow`} className="inline-flex min-h-10 items-center font-semibold text-primary underline underline-offset-4">
          {copy.plans}
        </Link>
        {(await pointsEnabled()) ? (
          <Link href="/earn-credits#points" className="inline-flex min-h-10 items-center font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground">
            {copy.points}
          </Link>
        ) : null}
      </span>
    </aside>
  );
}
