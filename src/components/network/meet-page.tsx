import "server-only";

import { meetPath } from "@/lib/club/links";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { discoverToday, type SideBusiness } from "@/lib/club/rankings";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";

import { BusinessRows } from "./business-rows";
import { ScreenFrame } from "./screen-page";

/** /network/meet - Meet Businesses. */
export type MeetSearch = { type?: string };

export async function MeetPage({ locale }: { locale: Locale; search: MeetSearch }) {
  const viewer = await loadViewer();
  let businesses: SideBusiness[] = [];
  try {
    businesses = await discoverToday(12, [], new Date());
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return (
    <ScreenFrame locale={locale} screen="meet" viewer={viewer} here={meetPath(locale)}>
      <BusinessRows locale={locale} rows={businesses.map((business) => ({ ...business, line: business.category }))} />
    </ScreenFrame>
  );
}
