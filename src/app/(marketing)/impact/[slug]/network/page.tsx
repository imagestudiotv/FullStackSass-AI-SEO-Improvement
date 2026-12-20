import type { Metadata } from "next";

import { topicMetadata, TopicPage } from "@/components/impact/topic-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /impact/<project>/network - the report's Network posts under its hashtag (docs/impact.md). */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return topicMetadata(DEFAULT_LOCALE, slug);
}

export default async function ImpactTopic({ params }: Props) {
  const { slug } = await params;
  return <TopicPage locale={DEFAULT_LOCALE} slug={slug} />;
}
