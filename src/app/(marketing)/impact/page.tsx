import type { Metadata } from "next";

import { impactLandingMetadata, ImpactLandingPage } from "@/components/impact/landing/landing-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /impact - what RepGet Impact is (docs/impact.md). Per request: an administrator sees it before it opens. */
export const dynamic = "force-dynamic";

export const generateMetadata = (): Promise<Metadata> => impactLandingMetadata(DEFAULT_LOCALE);

export default function ImpactLanding() {
  return <ImpactLandingPage locale={DEFAULT_LOCALE} />;
}
