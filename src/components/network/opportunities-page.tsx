import "server-only";

import Link from "next/link";

import { feedPath, opportunitiesPath } from "@/lib/club/links";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";

import { ScreenFrame } from "./screen-page";

/** /network/opportunities - Business Opportunities. */
export type OpportunitiesSearch = { category?: string; q?: string };

export async function OpportunitiesPage({ locale }: { locale: Locale; search: OpportunitiesSearch }) {
  const viewer = await loadViewer();
  return (
    <ScreenFrame locale={locale} screen="opportunities" viewer={viewer} here={opportunitiesPath(locale)}>
      <p className="panel pad">
        <Link className="textlink" href={feedPath(locale)}>
          {DEC17_NETWORK_COPY[locale].side.pulseCommunity}
        </Link>
      </p>
    </ScreenFrame>
  );
}
