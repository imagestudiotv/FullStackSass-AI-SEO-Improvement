import "server-only";

import Link from "next/link";
import { cache } from "react";

import { explorePath } from "@/lib/club/links";
import { loadEngageSummary } from "@/lib/club/engage-data";
import { loadViewer } from "@/lib/club/viewer";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

import { railData } from "./feed-page";
import { Icon } from "./icon";
import { NetworkShell } from "./shell";

/**
 * "Profile not found" inside the Network's frame (the design's empty state
 * with "Explore Network"), for /@<handle> and /<locale>/@<handle> when there
 * is no such public profile. The route's not-found.tsx renders it (Next
 * answers 404 and adds noindex); a not-found file gets no params, so the
 * profile page notes the request's language here before calling notFound().
 */

export const notFoundLocale = cache((): { locale: Locale } => ({ locale: DEFAULT_LOCALE }));

export async function ProfileNotFound({ locale: wanted }: { locale?: Locale } = {}) {
  const locale = wanted ?? notFoundLocale().locale;
  const copy = PROFILE_COPY[locale].notFound;
  const viewer = await loadViewer();
  const [rails, engage] = await Promise.all([railData(), loadEngageSummary(viewer)]);
  return (
    <NetworkShell locale={locale} viewer={viewer} active="none" here={explorePath(locale)} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      <div className="panel empty">
        <Icon name="user" />
        <h3>{copy.title}</h3>
        <p>{copy.body}</p>
        <Link className="btn primary" href={explorePath(locale)}>
          {copy.explore}
        </Link>
      </div>
    </NetworkShell>
  );
}
