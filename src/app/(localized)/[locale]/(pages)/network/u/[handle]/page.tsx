import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProfilePage, profilePageMetadata } from "@/components/network/profile-page";
import { isLocale } from "@/lib/i18n/config";

/** A Network profile in another language: /it/@<handle>, rewritten here (lib/seo/network-routes.ts). ?tab= picks the tab. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; handle: string }>; searchParams: Promise<{ tab?: string; paid?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, handle } = await params;
  return isLocale(locale) ? profilePageMetadata(locale, decodeURIComponent(handle)) : {};
}

export default async function LocalizedNetworkProfilePage({ params, searchParams }: Props) {
  const [{ locale, handle }, search] = await Promise.all([params, searchParams]);
  if (!isLocale(locale) || locale === "en") notFound();
  return <ProfilePage locale={locale} handle={decodeURIComponent(handle)} tab={search.tab} paid={search.paid} />;
}
