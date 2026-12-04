import type { Metadata } from "next";

import { AppFrame, NoProfile } from "@/components/network/app-frame";
import { VerifyView } from "@/components/network/verify-page";
import { requireSession } from "@/lib/auth-guard";
import { loadVerify } from "@/lib/club/engage-pages";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

/**
 * /network/verify - website ownership (DNS TXT, meta tag or file, checked on
 * the server) and the RepGet badge (docs/network.md, "Wave 2").
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Verification & badge | RepGet Network" };

type Props = { searchParams: Promise<{ as?: string }> };

export default async function NetworkVerifyPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search] = await Promise.all([resolveAppLocale(session.user.id), searchParams]);
  const data = await loadVerify(session.user.id, search.as ?? null);
  if (!data) {
    const copy = ENGAGE_COPY[locale];
    return (
      <AppFrame eyebrow={NETWORK_COPY[locale].network} title={copy.verify.title} subtitle={copy.verify.subtitle}>
        <NoProfile copy={copy} />
      </AppFrame>
    );
  }
  return <VerifyView locale={locale} data={data} />;
}
