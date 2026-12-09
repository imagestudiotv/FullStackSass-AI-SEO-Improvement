import { NetworkAppFrame } from "@/components/network/network-app-frame";
import { requireNetworkWebsite } from "@/lib/club/network-gate";

/**
 * Every signed-in /network/* page in the dashboard gets the Network's menu,
 * its Network Pro panel and the member's rail cards beside it (the design's
 * member view; components/network/network-app-frame.tsx).
 *
 * A member without a website adds one first (lib/club/network-gate.ts).
 */
export default async function NetworkAppLayout({ children }: LayoutProps<"/network">) {
  await requireNetworkWebsite();
  return <NetworkAppFrame>{children}</NetworkAppFrame>;
}
