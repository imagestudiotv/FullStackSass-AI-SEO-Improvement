import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { topicMetadata, TopicPage } from "@/components/impact/topic-page";
import { isLocale } from "@/lib/i18n/config";

/** A report's Network posts in another language: /it/impact/<project>/network. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  return isLocale(locale) ? topicMetadata(locale, slug) : {};
}

export default async function LocalizedImpactTopic({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale) || locale === "en") notFound();
  return <TopicPage locale={locale} slug={slug} />;
}
