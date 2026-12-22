import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";

import { ROOT_METADATA } from "../../../root-document";
import { PlanFrame } from "../../plan/plan-frame";

/** Root layout of the 30-day plan funnel in the other languages. An unknown one is the page's 404. */
export const metadata = ROOT_METADATA;

export default async function LocalizedPlanLayout({ children, params }: LayoutProps<"/[locale]/plan">) {
  const { locale } = await params;
  return <PlanFrame locale={isLocale(locale) ? locale : DEFAULT_LOCALE}>{children}</PlanFrame>;
}
