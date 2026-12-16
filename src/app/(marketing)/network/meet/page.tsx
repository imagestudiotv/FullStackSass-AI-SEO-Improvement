import type { Metadata } from "next";

import { MeetPage, type MeetSearch } from "@/components/network/meet-page";
import { screenMetadata } from "@/components/network/screen-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /network/meet - Meet Businesses: one business at a time (docs/network.md, "The redesign"). Per request. */
export const dynamic = "force-dynamic";

export function generateMetadata(): Promise<Metadata> {
  return screenMetadata(DEFAULT_LOCALE, "meet");
}

type Props = { searchParams: Promise<MeetSearch> };

export default async function NetworkMeetPage({ searchParams }: Props) {
  return <MeetPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
