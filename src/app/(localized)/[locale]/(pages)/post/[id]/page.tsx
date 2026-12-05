import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { PostPage, postPageMetadata } from "@/components/network/post-page";
import { isLocale } from "@/lib/i18n/config";

/** A Network post's discussion in another language: /it/post/<id> (components/network/post-page.tsx). */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  return isLocale(locale) ? postPageMetadata(locale, decodeURIComponent(id)) : {};
}

export default async function LocalizedNetworkPostPage({ params }: Props) {
  const { locale, id } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <PostPage locale={locale} id={decodeURIComponent(id)} />;
}
