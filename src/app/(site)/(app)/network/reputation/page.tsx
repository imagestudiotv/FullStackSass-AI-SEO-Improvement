import type { Metadata } from "next";

import { AppFrame, NoProfile } from "@/components/network/app-frame";
import { ReputationView } from "@/components/network/reputation-page";
import { requireSession } from "@/lib/auth-guard";
import { loadReputation } from "@/lib/club/engage-pages";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

/**
 * /network/reputation - the member's reputation, rewards and streak,
 * achievements and invitations (docs/network.md, "Wave 2"). ?as=<profile id>
 * shows another of the member's profiles.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Reputation | RepGet Network" };

type Props = { searchParams: Promise<{ as?: string }> };

export default async function NetworkReputationPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search] = await Promise.all([resolveAppLocale(session.user.id), searchParams]);
  const data = await loadReputation(session.user.id, search.as ?? null);
  if (!data) {
    const copy = ENGAGE_COPY[locale];
    return (
      <AppFrame eyebrow={NETWORK_COPY[locale].network} title={copy.rp.title} subtitle={copy.rp.subtitle}>
        <NoProfile copy={copy} />
      </AppFrame>
    );
  }
  return <ReputationView locale={locale} data={data} />;
}
