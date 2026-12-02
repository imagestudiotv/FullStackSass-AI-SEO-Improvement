import type { Metadata } from "next";

import { blogPage } from "@/lib/blog/pagination";

import { dumitruAuthorMetadata, dumitruAuthorPage } from "../dumitru-author";

/**
 * Dumitru Culiuc's author page in English. The page itself, shared with
 * /it/blog/author/dumitru-culiuc and the other languages, is ../dumitru-author.tsx.
 */
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  return dumitruAuthorMetadata("en", blogPage((await searchParams).page));
}

export default async function DumitruAuthorPage({ searchParams }: Props) {
  return dumitruAuthorPage({ locale: "en", page: blogPage((await searchParams).page) });
}
