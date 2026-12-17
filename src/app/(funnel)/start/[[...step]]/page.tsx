import { StartPage, startMetadata } from "../start-page";

export const metadata = startMetadata("en");

// What the Free plan gives, and whether places are left, as of now: like /pricing.
export const dynamic = "force-dynamic";

/** The start funnel, where ads lead (start-page.tsx); other languages: [locale]/start. */
export default async function EnglishStartPage({ params, searchParams }: PageProps<"/start/[[...step]]">) {
  return <StartPage locale="en" segments={(await params).step} searchParams={await searchParams} />;
}
