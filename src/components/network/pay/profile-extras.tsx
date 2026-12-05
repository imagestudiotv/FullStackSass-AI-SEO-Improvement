import "server-only";

import { headers } from "next/headers";
import Link from "next/link";

import { LINK_BOOST_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { isBotAgent, recordProfileView } from "@/lib/club/stats";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

import { PayIcon } from "./pay-icon";

import "./network-pay.css";

/**
 * The paid side's part of a public profile (/@handle; docs/network.md):
 *  - counts the view for the analytics page (not the owner's, not bots);
 *  - the owner only: the mini link boost ("Turn on the dofollow link - free
 *    with the badge, or 4,99 EUR without the badge") while the link is
 *    nofollow, and Promote.
 * The contact details and the showcase are the profile's own panels now
 * (components/network/contact.tsx, showcase-panel.tsx), for every plan.
 */
export async function ProfileExtras({ profileId, locale, owner, dofollow, forced }: { profileId: string; locale: Locale; owner: boolean; dofollow: boolean; forced: boolean }) {
  const copy = NETWORK_PAY_COPY[locale];
  try {
    if (!owner && !isBotAgent((await headers()).get("user-agent"))) await recordProfileView(profileId);
  } catch (error) {
    // Before migration 0110 the profile still renders, without the count.
    if (!isMissingClubSchema(error)) throw error;
  }
  if (!owner || dofollow || forced) return null;
  return (
    <div className="panel pad link-boost-mini">
      <div className="row between flexwrap">
        <div>
          <h3>{copy.link.miniTitle}</h3>
          <p className="muted small" style={{ marginTop: 4 }}>
            {copy.link.miniBody}
          </p>
        </div>
        <div className="row">
          <Link className="btn primary sm" href={`${LINK_BOOST_PATH}?id=${profileId}`}>
            <PayIcon name="link" /> {copy.link.miniCta}
          </Link>
          <Link className="btn sm" href={`${PROMOTE_PATH}?id=${profileId}`}>
            <PayIcon name="rocket" /> {copy.profile.promote}
          </Link>
        </div>
      </div>
    </div>
  );
}
