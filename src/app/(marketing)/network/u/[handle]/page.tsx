import type { Metadata } from "next";

import { ProfilePage, profilePageMetadata } from "@/components/network/profile-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/**
 * A Network profile. Its public address is /@<handle>, rewritten here by
 * next.config.ts (lib/seo/network-routes.ts): "@" folders are parallel-route
 * slots in this Next.js. Per request. ?tab= picks the profile's tab;
 * ?paid=success comes back from the showcase checkout.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ tab?: string; paid?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  return profilePageMetadata(DEFAULT_LOCALE, decodeURIComponent(handle));
}

export default async function NetworkProfilePage({ params, searchParams }: Props) {
  const [{ handle }, search] = await Promise.all([params, searchParams]);
  return <ProfilePage locale={DEFAULT_LOCALE} handle={decodeURIComponent(handle)} tab={search.tab} paid={search.paid} />;
}
