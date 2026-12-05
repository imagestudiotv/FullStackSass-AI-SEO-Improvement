import type { Metadata } from "next";

import { AppFrame, NoProfile } from "@/components/network/app-frame";
import { LinkBoostContents } from "@/components/network/pay/link-boost-panel";
import { VerifyView } from "@/components/network/verify-page";
import { requireSession } from "@/lib/auth-guard";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { loadVerify } from "@/lib/club/engage-pages";
import { isDofollow } from "@/lib/club/links";
import { getProfileByHandle } from "@/lib/club/profiles";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

/**
 * /network/verify - website ownership (DNS TXT, meta tag or file, checked on
 * the server) and the RepGet badge (docs/network.md, "Wave 2"), with the
 * design's link-boost panel (pay/link-boost-panel.tsx) on the right and in
 * the "Website link spotlight" dialog.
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
  const [page, forced] = await Promise.all([getProfileByHandle(data.profile.handle), forceNofollowEnabled()]);
  // "Your spotlight is active": the link is dofollow through a purchase or the badge (a paid plan's is not a spotlight).
  const linkActive = Boolean(page && page.dofollowSource !== "plan" && isDofollow({ source: page.dofollowSource, until: page.dofollowUntil }, forced));
  return <VerifyView locale={locale} data={data} linkActive={linkActive} linkBoost={page ? <LinkBoostContents page={page} locale={locale} /> : undefined} />;
}
