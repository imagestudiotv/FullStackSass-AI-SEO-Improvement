import "server-only";

import { rankingsPath } from "@/lib/club/links";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { reputationRanking, type RankedBusiness } from "@/lib/club/rankings";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { format, formatNumber } from "@/lib/i18n/format";

import { BusinessRows } from "./business-rows";
import { ScreenFrame } from "./screen-page";

/**
 * /network/rankings - Business Rankings: the month's businesses by the
 * reputation they earned. Not finished (network-screens.ts): the design's
 * podium, all-time and trending views are PART 4 of the redesign.
 */
export type RankingsSearch = { period?: string };

export async function RankingsPage({ locale }: { locale: Locale; search: RankingsSearch }) {
  const copy = DEC17_NETWORK_COPY[locale].side;
  const viewer = await loadViewer();
  let entries: RankedBusiness[] = [];
  try {
    ({ entries } = await reputationRanking({ period: "month", limit: 20 }));
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return (
    <ScreenFrame locale={locale} screen="rankings" viewer={viewer} here={rankingsPath(locale)}>
      <h2 className="n17-h2">{copy.top}</h2>
      {entries.length === 0 ? (
        <p className="panel pad muted">{copy.topEmpty}</p>
      ) : (
        <BusinessRows
          locale={locale}
          rows={entries.map((entry) => ({
            id: entry.id,
            handle: entry.handle,
            businessName: entry.businessName,
            logoUrl: entry.logoUrl,
            line: entry.category,
            lead: <span className="n17-position">{entry.position}</span>,
            end: <small className="muted">{format(copy.topPoints, { points: formatNumber(entry.points, locale) })}</small>,
          }))}
        />
      )}
    </ScreenFrame>
  );
}
