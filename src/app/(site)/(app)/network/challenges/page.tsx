import type { Metadata } from "next";

import { AppFrame, NoProfile } from "@/components/network/app-frame";
import { ChallengesView } from "@/components/network/challenges-page";
import { requireSession } from "@/lib/auth-guard";
import { loadChallenges } from "@/lib/club/engage-pages";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

/** /network/challenges - small growth experiments, progress per profile (docs/network.md, "Wave 2"). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Challenges | RepGet Network" };

type Props = { searchParams: Promise<{ as?: string }> };

export default async function NetworkChallengesPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search] = await Promise.all([resolveAppLocale(session.user.id), searchParams]);
  const data = await loadChallenges(session.user.id, search.as ?? null);
  if (!data) {
    const copy = ENGAGE_COPY[locale];
    return (
      <AppFrame eyebrow={NETWORK_COPY[locale].network} title={copy.challenges.title} subtitle={copy.challenges.subtitle}>
        <NoProfile copy={copy} />
      </AppFrame>
    );
  }
  return <ChallengesView locale={locale} owned={data.owned} profile={data.profile} progress={data.progress} />;
}
