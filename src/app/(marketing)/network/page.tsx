import type { Metadata } from "next";

import { FeedPage, feedMetadata, type FeedSearch } from "@/components/network/feed-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/**
 * /network - the Network's landing, the community feed (Daniel,
 * 2026-12-04; docs/network.md). Per request: posts, counts and the viewer.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = feedMetadata(DEFAULT_LOCALE);

type Props = { searchParams: Promise<FeedSearch> };

export default async function NetworkPage({ searchParams }: Props) {
  return <FeedPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
