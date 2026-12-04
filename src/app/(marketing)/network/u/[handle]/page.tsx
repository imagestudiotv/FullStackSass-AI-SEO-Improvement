import type { Metadata } from "next";

import { ProfilePage, profilePageMetadata } from "@/components/network/profile-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/**
 * A Network profile. Its public address is /@<handle>, rewritten here by
 * next.config.ts (lib/seo/network-routes.ts): "@" folders are parallel-route
 * slots in this Next.js. Per request.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ handle: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params;
  return profilePageMetadata(DEFAULT_LOCALE, decodeURIComponent(handle));
}

export default async function NetworkProfilePage({ params }: Props) {
  const { handle } = await params;
  return <ProfilePage locale={DEFAULT_LOCALE} handle={decodeURIComponent(handle)} />;
}
