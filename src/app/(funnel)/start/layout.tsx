import { ROOT_METADATA } from "../../root-document";
import { FunnelFrame } from "../funnel-frame";

/** Root layout of the start funnel in English; other languages: ../[locale]/start/layout.tsx. */
export const metadata = ROOT_METADATA;

export default function StartLayout({ children }: LayoutProps<"/start">) {
  return <FunnelFrame locale="en">{children}</FunnelFrame>;
}
