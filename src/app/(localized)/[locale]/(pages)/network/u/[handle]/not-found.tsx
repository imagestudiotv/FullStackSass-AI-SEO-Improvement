import type { Metadata } from "next";

import { ProfileNotFound } from "@/components/network/profile-not-found";

/** /<locale>/@<handle> with no public profile: the Network's own "Profile not found" in the page's language (404, noindex). */
export const metadata: Metadata = { title: "Profile not found | RepGet Network", robots: { index: false } };

export default function LocalizedNetworkProfileNotFound() {
  return <ProfileNotFound />;
}
