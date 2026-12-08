import type { ReactNode } from "react";

import { requireNetworkWebsite } from "@/lib/club/network-gate";

/**
 * The signed-in view of the public Network pages (the proxy's rewrite of
 * /network, /network/explore, a profile... for a request with a session
 * cookie). The Network is for websites and businesses: a member without a
 * website adds one first (lib/club/network-gate.ts). Visitors never come
 * through here: they get the public pages.
 */
export default async function NetworkInAppLayout({ children }: { children: ReactNode }) {
  await requireNetworkWebsite();
  return children;
}
