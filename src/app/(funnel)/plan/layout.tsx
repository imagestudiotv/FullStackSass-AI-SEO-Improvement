import { ROOT_METADATA } from "../../root-document";
import { PlanFrame } from "./plan-frame";

/** Root layout of the 30-day plan funnel in English; other languages: ../[locale]/plan/layout.tsx. */
export const metadata = ROOT_METADATA;

export default function PlanLayout({ children }: LayoutProps<"/plan">) {
  return <PlanFrame locale="en">{children}</PlanFrame>;
}
