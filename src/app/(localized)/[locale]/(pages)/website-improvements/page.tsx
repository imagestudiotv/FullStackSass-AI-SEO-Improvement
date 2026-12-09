import { notFound } from "next/navigation";

import { isLocale, LOCALES } from "@/lib/i18n/config";
import { WEBSITE_IMPROVEMENTS_COPY } from "@/lib/marketing/website-improvements/copy";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { WebsiteImprovementsContent } from "@/app/(marketing)/website-improvements/website-improvements-page";

/** /website-improvements in the other five languages. */
export function generateStaticParams() {
  return LOCALES.filter((locale) => locale !== "en").map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: PageProps<"/[locale]/website-improvements">) {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = WEBSITE_IMPROVEMENTS_COPY[locale];
  return { title: t.metaTitle, description: t.metaDescription, ...publicPageMetadata("/website-improvements", { locale }) };
}

export default async function LocalisedWebsiteImprovementsPage({ params }: PageProps<"/[locale]/website-improvements">) {
  const { locale } = await params;
  // English lives at /website-improvements.
  if (!isLocale(locale) || locale === "en") notFound();
  return <WebsiteImprovementsContent locale={locale} />;
}
