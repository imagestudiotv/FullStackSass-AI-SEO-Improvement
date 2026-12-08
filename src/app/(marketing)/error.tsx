"use client";

import { SiteErrorPanel } from "@/components/site-error-panel";

/**
 * Error boundary of the English public pages - the Network (/network) among
 * them - inside the site's header and footer (client, 2026-12-08: "/network:
 * Something went wrong", often). Before it, any page error went up to the
 * last-resort screen (app/global-error.tsx), with no menu and no footer. A
 * page left open across a deploy reloads itself once; every error is
 * reported (components/site-error-panel.tsx, lib/client-errors.ts).
 *
 * It does not cover this segment's layout: a throw there is still
 * global-error's.
 */
export default function MarketingError({ error, retry }: { error: unknown; retry: () => void }) {
  return <SiteErrorPanel error={error} retry={retry} />;
}
