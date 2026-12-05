import type { Metadata } from "next";

import { ProfileNotFound } from "@/components/network/profile-not-found";

/** /@<handle> with no public profile: the Network's own "Profile not found" (404, noindex). */
export const metadata: Metadata = { title: "Profile not found | RepGet Network", robots: { index: false } };

export default function NetworkProfileNotFound() {
  return <ProfileNotFound />;
}
