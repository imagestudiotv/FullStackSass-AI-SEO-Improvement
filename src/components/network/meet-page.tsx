import "server-only";

import Link from "next/link";

import { meetPath } from "@/lib/club/links";
import { businessesToMeet } from "@/lib/club/meet";
import { LISTING_TYPES, readListingType } from "@/lib/club/profile-look";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_MEET_COPY } from "@/lib/i18n/dec17-network-meet";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

import { Icon } from "./icon";
import { MeetDeck } from "./meet-deck";
import { postEngageCopy } from "./post-engage";
import { ScreenFrame } from "./screen-page";
import { SIGN_UP_HREF, signInHref } from "./shell";

/**
 * /network/meet - Meet Businesses (16 Dec 2026 design #meet-deck): one
 * business at a time (meet-deck.tsx), all of them, the Business profiles or
 * the website listings (?type=).
 */
export type MeetSearch = { type?: string };

export async function MeetPage({ locale, search }: { locale: Locale; search: MeetSearch }) {
  const copy = NETWORK_MEET_COPY[locale];
  const network = NETWORK_COPY[locale];
  const profile = PROFILE_COPY[locale];
  const type = readListingType(search.type);
  const viewer = await loadViewer();
  const { total, businesses } = await businessesToMeet(viewer, { locale, type });
  const here = meetPath(locale, { type: type === "all" ? undefined : type });
  return (
    <ScreenFrame
      locale={locale}
      screen="meet"
      viewer={viewer}
      here={here}
      action={
        viewer.signedIn ? null : (
          <a className="btn primary" href={SIGN_UP_HREF}>
            <Icon name="plus" />
            {network.explore.joinNetwork}
          </a>
        )
      }
    >
      <nav className="n17-filters n17-meet-filters" aria-label={copy.filters.label}>
        {LISTING_TYPES.map((item) => (
          <Link key={item} className="n17-filter" href={meetPath(locale, { type: item === "all" ? undefined : item })} aria-current={item === type ? "true" : undefined} scroll={false}>
            {copy.filters[item]}
          </Link>
        ))}
      </nav>
      <MeetDeck
        key={type}
        locale={locale}
        type={type}
        initial={businesses}
        total={total}
        rankCopy={postEngageCopy(locale).rank}
        signInHref={viewer.signedIn ? null : signInHref(here)}
        copy={{
          ...copy,
          typeBusiness: profile.type.business,
          typeWebsite: profile.type.website,
          follow: network.feed.follow,
          following: network.feed.following,
          visitWebsite: network.explore.visitWebsite,
          followers: network.explore.followers,
          upvote: profile.header.upvote,
          upvotes: profile.header.upvotes,
          views: profile.header.views,
          comment: profile.header.comment,
          comments: profile.header.comments,
          upvoteAria: profile.header.upvoteAria,
          removeUpvoteAria: profile.header.removeUpvoteAria,
          upvoted: profile.header.upvoted,
          upvoteRemoved: profile.header.upvoteRemoved,
          followingToast: profile.header.followingToast,
          unfollowedToast: profile.header.unfollowedToast,
          spotlight: { paidTitle: profile.header.spotlightPaid, badgeTitle: profile.header.spotlightBadge, sponsored: profile.showcase.sponsored },
        }}
      />
    </ScreenFrame>
  );
}
