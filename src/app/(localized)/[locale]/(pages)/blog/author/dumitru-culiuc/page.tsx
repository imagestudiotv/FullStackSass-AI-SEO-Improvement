import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { blogPage } from "@/lib/blog/pagination";
import { isLocale, type Locale } from "@/lib/i18n/config";

import { dumitruAuthorMetadata, dumitruAuthorPage } from "@/app/(marketing)/blog/author/dumitru-author";

/**
 * Dumitru Culiuc's author page in another language than English:
 * /it/blog/author/dumitru-culiuc (Daniel, 2026-12-02). His bio and posts in
 * that language; the page is app/(marketing)/blog/author/dumitru-author.tsx,
 * shared with the English one.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ page?: string | string[] }> };

async function language(params: Props["params"]): Promise<Exclude<Locale, "en">> {
  const { locale } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return locale;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  return dumitruAuthorMetadata(await language(params), blogPage((await searchParams).page));
}

export default async function LocaleDumitruAuthorPage({ params, searchParams }: Props) {
  return dumitruAuthorPage({ locale: await language(params), page: blogPage((await searchParams).page) });
}
