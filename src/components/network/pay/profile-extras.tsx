import "server-only";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";

import { getSession } from "@/lib/auth-guard";
import { COLLAB_PATH } from "@/lib/club/engage-config";
import { ownedProfiles } from "@/lib/club/ownership";
import { LINK_BOOST_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { isBotAgent, recordProfileView } from "@/lib/club/stats";
import { viewSource } from "@/lib/club/stats-rules";
import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

import { PayIcon } from "./pay-icon";

import "./network-pay.css";

/**
 * The paid side's part of a public profile (/@handle; docs/network.md):
 *  - counts the view for the analytics page (not the owner's, not bots),
 *    in its discovery source (the Referer: Explore, the feed, a search
 *    engine, or direct / shared - lib/club/stats-rules.ts viewSource);
 *  - a signed-in member with a profile of their own, on someone else's
 *    profile: "Worked with ...? Request a collaboration" (the reputation
 *    task "Complete a collaboration"; /network/collaborations?with=<handle>);
 *  - the owner only: the mini link boost ("Turn on the dofollow link - free
 *    with the badge, or 4,99 EUR without the badge") while the link is
 *    nofollow, and Promote.
 * The contact details and the showcase are the profile's own panels
 * (components/network/contact.tsx, showcase-panel.tsx), for every plan.
 */
export async function ProfileExtras({ profileId, businessName, locale, owner, dofollow, forced }: { profileId: string; businessName?: string; locale: Locale; owner: boolean; dofollow: boolean; forced: boolean }) {
  const copy = NETWORK_PAY_COPY[locale];
  let collabHandle: string | null = null;
  try {
    const request = await headers();
    if (!owner && !isBotAgent(request.get("user-agent"))) {
      await recordProfileView(profileId, undefined, undefined, viewSource(request.get("referer"), request.get("x-forwarded-host") ?? request.get("host")));
    }
    if (!owner) {
      const userId = (await getSession().catch(() => null))?.user?.id;
      const mine = userId ? await ownedProfiles(userId) : [];
      if (mine.length > 0 && !mine.some((item) => item.id === profileId)) {
        const [row] = await db.select({ handle: clubProfiles.handle }).from(clubProfiles).where(eq(clubProfiles.id, profileId)).limit(1);
        collabHandle = row?.handle ?? null;
      }
    }
  } catch (error) {
    // Before migration 0110 the profile still renders, without the count.
    if (!isMissingClubSchema(error)) throw error;
  }
  if (collabHandle) {
    const collab = GROWTH_COPY[locale].collab;
    return (
      <div className="panel pad rgn-collab-ask">
        <div className="row between flexwrap">
          <div>
            <h3>{format(collab.profileTitle, { name: businessName ?? `@${collabHandle}` })}</h3>
            <p className="muted small" style={{ marginTop: 4 }}>
              {collab.profileBody}
            </p>
          </div>
          <Link className="btn sm" href={`${COLLAB_PATH}?with=${collabHandle}`}>
            <PayIcon name="users" /> {collab.profileCta}
          </Link>
        </div>
      </div>
    );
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
