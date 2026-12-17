import { notFound } from "next/navigation";

import { isLocale } from "@/lib/i18n/config";

import { StartPage, startMetadata } from "../../../start/start-page";

// Per request, like the English page.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/start/[[...step]]">) {
  const { locale } = await params;
  return isLocale(locale) ? startMetadata(locale) : {};
}

/** The start funnel in Spanish, French, Italian, German and Romanian. */
export default async function LocalizedStartPage({ params, searchParams }: PageProps<"/[locale]/start/[[...step]]">) {
  const { locale, step } = await params;
  // English lives at /start.
  if (!isLocale(locale) || locale === "en") notFound();
  return <StartPage locale={locale} segments={step} searchParams={await searchParams} />;
}
