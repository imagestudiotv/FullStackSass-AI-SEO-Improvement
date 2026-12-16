import { CircleCheck } from "lucide-react";
import Link from "next/link";

import { profilePath } from "@/lib/club/links";
import { proState } from "@/lib/club/pro";
import type { Locale } from "@/lib/i18n/config";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";

import styles from "./published-banner.module.css";

/**
 * "Your profile is published." at the top of the Network home, after
 * "Approve & publish" on the funnel's review (client's design, 2026-12-08:
 * network-welcome), which comes back with ?published=1.
 */
export async function PublishedBanner({ locale, profile }: { locale: Locale; profile: { id: string; handle: string } }) {
  const t = networkFunnelCopy(locale).published;
  const business = await proState(profile.id)
    .then((state) => state.business)
    .catch(() => false);
  return (
    <div className={styles.banner} role="status">
      <CircleCheck aria-hidden="true" />
      <div>
        <b>{t.title}</b>
        <p>{business ? t.textBusiness : t.textFree}</p>
      </div>
      <Link href={profilePath(locale, profile.handle)}>{t.view}</Link>
    </div>
  );
}
