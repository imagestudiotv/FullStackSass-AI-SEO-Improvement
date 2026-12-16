import "server-only";

import { discoveryPath } from "@/lib/club/links";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { discoverToday, type SideBusiness } from "@/lib/club/rankings";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";

import { BusinessRows } from "./business-rows";
import { ScreenFrame } from "./screen-page";

/**
 * /network/discovery - Business Discovery: the businesses of the day. Not
 * finished (network-screens.ts): Business of the week (lib/club/weekly-picks.ts),
 * Business Match, Collections and Connections are PART 4 of the redesign.
 */
export type DiscoverySearch = { tab?: string };

export async function DiscoveryPage({ locale }: { locale: Locale; search: DiscoverySearch }) {
  const copy = DEC17_NETWORK_COPY[locale].side;
  const viewer = await loadViewer();
  let businesses: SideBusiness[] = [];
  try {
    businesses = await discoverToday(
      12,
      viewer.profiles.map((profile) => profile.id),
      new Date(),
    );
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return (
    <ScreenFrame locale={locale} screen="discovery" viewer={viewer} here={discoveryPath(locale)}>
      <h2 className="n17-h2">{copy.discover}</h2>
      <BusinessRows locale={locale} rows={businesses.map((business) => ({ ...business, line: business.category }))} />
    </ScreenFrame>
  );
}
