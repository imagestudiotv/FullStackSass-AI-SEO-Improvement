import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { verifyMetadata, VerifyPage, type VerifySearch } from "@/components/impact/verify-page";
import { isLocale } from "@/lib/i18n/config";

/** "Check a report" in another language: /it/impact/verify. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<VerifySearch> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isLocale(locale) ? verifyMetadata(locale) : {};
}

export default async function LocalizedImpactVerify({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <VerifyPage locale={locale} search={await searchParams} />;
}
