import { NetworkAppFrame } from "@/components/network/network-app-frame";

/**
 * Every signed-in /network/* page in the dashboard gets the Network's menu,
 * its Network Pro panel and the member's rail cards beside it (the design's
 * member view; components/network/network-app-frame.tsx).
 */
export default function NetworkAppLayout({ children }: LayoutProps<"/network">) {
  return <NetworkAppFrame>{children}</NetworkAppFrame>;
}
