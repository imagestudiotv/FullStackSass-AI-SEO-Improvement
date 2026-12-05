import type { Metadata } from "next";

import { AppFrame, NoProfile } from "@/components/network/app-frame";
import { CollaborationsView } from "@/components/network/collaborations-page";
import { requireSession } from "@/lib/auth-guard";
import { listCollaborations } from "@/lib/club/collaborations";
import { actingProfile, ownedProfiles } from "@/lib/club/ownership";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

/**
 * /network/collaborations - request, confirm and review collaborations, the
 * reputation task "Complete a collaboration" (+150 Reputation each).
 * ?as=<profile id> for a member with several profiles; ?with=<handle>
 * fills in the partner (the "Request a collaboration" link on a profile).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Collaborations | RepGet Network" };

type Props = { searchParams: Promise<{ as?: string; with?: string }> };

export default async function NetworkCollaborationsPage({ searchParams }: Props) {
  const session = await requireSession();
  const [locale, search] = await Promise.all([resolveAppLocale(session.user.id), searchParams]);
  const [owned, profile] = await Promise.all([ownedProfiles(session.user.id), actingProfile(session.user.id, search.as ?? null)]);
  const copy = GROWTH_COPY[locale].collab;
  if (!profile) {
    return (
      <AppFrame eyebrow={NETWORK_COPY[locale].network} title={copy.title} subtitle={copy.subtitle}>
        <NoProfile copy={ENGAGE_COPY[locale]} />
      </AppFrame>
    );
  }
  let items: Awaited<ReturnType<typeof listCollaborations>> = [];
  try {
    items = await listCollaborations(profile.id);
  } catch (error) {
    // Before the growth migration (club_collaborations) the page still opens, empty.
    if (!isMissingClubSchema(error)) throw error;
  }
  const partner = /^@?[a-z0-9-]{2,40}$/i.test(search.with ?? "") ? `@${String(search.with).replace(/^@/, "").toLowerCase()}` : "";
  return <CollaborationsView locale={locale} owned={owned} profile={profile} items={items} partner={partner} />;
}
