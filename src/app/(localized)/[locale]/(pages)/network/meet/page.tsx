import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { MeetPage, type MeetSearch } from "@/components/network/meet-page";
import { screenMetadata } from "@/components/network/screen-page";
import { isLocale } from "@/lib/i18n/config";

/** Meet Businesses: one business at a time in another language: /it/network/meet. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<MeetSearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? screenMetadata(locale, "meet") : {};
}

export default async function LocalizedNetworkMeetPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <MeetPage locale={locale} search={await searchParams} />;
}
