import type { Metadata } from "next";

import { memberView } from "@/components/network/member-view-state";
import { ProfileNotFound } from "@/components/network/profile-not-found";

export const metadata: Metadata = { title: "Profile not found | RepGet Network", robots: { index: false } };

/**
 * The member view's not-found (lib/club/member-view.ts): an unknown /@handle
 * shows the design's in-shell "Profile not found" inside the dashboard, as the
 * public route's not-found does in the site's frame.
 */
export default function NetworkMemberViewNotFound() {
  memberView().inApp = true;
  return <ProfileNotFound />;
}
