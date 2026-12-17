import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n/config";

import { ROOT_METADATA } from "../../../root-document";
import { FunnelFrame } from "../../funnel-frame";

/** Root layout of the start funnel in the other languages. An unknown one is the page's 404. */
export const metadata = ROOT_METADATA;

export default async function LocalizedStartLayout({ children, params }: LayoutProps<"/[locale]/start">) {
  const { locale } = await params;
  return <FunnelFrame locale={isLocale(locale) ? locale : DEFAULT_LOCALE}>{children}</FunnelFrame>;
}
