import { notFound } from "next/navigation";

import { isLocale, LOCALES } from "@/lib/i18n/config";
import { ABOUT_COPY } from "@/lib/marketing/about/copy";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import { readImageStudioSettings } from "@/lib/success-stories/image-studio-read";
import { AboutPageContent } from "@/app/(marketing)/about/about-page";

/**
 * Localised about page: /es/about, /fr/about, /it/about, /de/about, /ro/about.
 *
 * Same component as the English page, different copy. hreflang tells
 * search engines these are one page in six languages rather than six pages
 * competing with each other.
 */
export const revalidate = 3600;

export function generateStaticParams() {
  return LOCALES.filter((locale) => locale !== "en").map((locale) => ({
    locale,
  }));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/about">) {
  const { locale } = await params;
  if (!isLocale(locale)) return {};

  const t = ABOUT_COPY[locale];
  return {
    title: { absolute: t.metaTitle },
    description: t.metaDescription,
    ...publicPageMetadata("/about", { locale }),
  };
}

export default async function LocalisedAboutPage({
  params,
}: PageProps<"/[locale]/about">) {
  const { locale } = await params;
  // English lives at /about; /en/about would be a second URL for one page.
  if (!isLocale(locale) || locale === "en") notFound();

  return <AboutPageContent locale={locale} imageStudio={await readImageStudioSettings()} />;
}
