import type { Metadata } from "next";

import { verifyMetadata, VerifyPage, type VerifySearch } from "@/components/impact/verify-page";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

/** /impact/verify?report= - "Check a report" (docs/impact.md). */
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<VerifySearch> };

export const generateMetadata = (): Promise<Metadata> => verifyMetadata(DEFAULT_LOCALE);

export default async function ImpactVerify({ searchParams }: Props) {
  return <VerifyPage locale={DEFAULT_LOCALE} search={await searchParams} />;
}
