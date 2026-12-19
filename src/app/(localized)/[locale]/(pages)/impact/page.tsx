import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { impactLandingMetadata, ImpactLandingPage } from "@/components/impact/landing/landing-page";
import { isLocale } from "@/lib/i18n/config";

/** RepGet Impact's landing page in another language: /it/impact. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? impactLandingMetadata(locale) : {};
}

export default async function LocalizedImpactLanding({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <ImpactLandingPage locale={locale} />;
}
