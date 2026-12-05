import type { Metadata } from "next";

import { PostPage, postPageMetadata } from "@/components/network/post-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/**
 * /post/<id> - a Network post's discussion (design route /post/:id): the
 * post in full with its comments. Per request: counts, comments and the
 * viewer change all the time.
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return postPageMetadata(DEFAULT_LOCALE, decodeURIComponent(id));
}

export default async function NetworkPostPage({ params }: Props) {
  const { id } = await params;
  return <PostPage locale={DEFAULT_LOCALE} id={decodeURIComponent(id)} />;
}
