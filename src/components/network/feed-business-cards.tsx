import "server-only";

import Link from "next/link";

import { countryLabel } from "@/lib/club/countries";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { feedbackCounts } from "@/lib/club/feedback";
import { isDofollow, profileLinkRel, profilePath } from "@/lib/club/links";
import { profileTotals } from "@/lib/club/profile-data";
import { linkSpotlight, profileType } from "@/lib/club/profile-look";
import { isMissingClubSchema, type ClubCard } from "@/lib/club/profiles";
import type { Placed } from "@/lib/club/promotion-rules";
import { savedIds } from "@/lib/club/saves";
import { viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { format, formatNumber } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

import { Avatar } from "./avatar";
import { FollowButton, UpvoteProfileButton } from "./buttons";
import { ConnectionsButton, type ConnectionsCopy } from "./connections";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { SponsoredChip } from "./pay/sponsored";
import { postEngageCopy } from "./post-engage";
import { RankButton } from "./rank-button";
import { SaveIconButton } from "./save-icon-button";
import { WebsiteLink } from "./website-link";

import "./profile.css";
import "./network-dec8.css";

/**
 * The directory's cards under the feed's "Explore businesses" (16 Dec 2026
 * design directoryCard), as Explore lists them (explore-page.tsx).
 */

/** A read whose table may not be there yet: the cards show without it. */
async function tolerant<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] a directory extra could not be read", error);
    return fallback;
  }
}

export async function FeedBusinessCards({ locale, viewer, entries, signIn }: { locale: Locale; viewer: ClubViewer; entries: Placed<ClubCard>[]; /** Null when signed in. */ signIn: string | null }) {
  const copy = NETWORK_COPY[locale];
  const pcopy = PROFILE_COPY[locale];
  const ids = entries.map(({ item }) => item.id);
  const [marks, forced, totals, feedback, saved] = await Promise.all([
    viewerMarks(viewer, { profileIds: ids }),
    forceNofollowEnabled(),
    tolerant(() => profileTotals(ids), new Map<string, { views: number; clicks: number }>()),
    tolerant(() => feedbackCounts(ids), new Map<string, number>()),
    tolerant(() => savedIds(viewer.userId, "profile", ids), new Set<string>()),
  ]);
  const now = new Date();
  const rankCopy = postEngageCopy(locale).rank;
  const spotlightCopy = { paidTitle: pcopy.header.spotlightPaid, badgeTitle: pcopy.header.spotlightBadge, sponsored: pcopy.showcase.sponsored };
  const connectionsCopy: ConnectionsCopy = {
    ...pcopy.connections,
    close: pcopy.common.close,
    follow: copy.feed.follow,
    followingButton: copy.feed.following,
    yourProfile: pcopy.header.yourProfile,
    followingToast: pcopy.header.followingToast,
    unfollowedToast: pcopy.header.unfollowedToast,
    statFollowers: copy.profile.followers,
    statFollowing: copy.profile.following,
  };
  return (
    <div className="explore-list">
      {entries.map(({ item: entry, label }, index) => {
        const href = profilePath(locale, entry.handle);
        const own = marks.own.has(entry.id);
        const linkState = { source: entry.dofollowSource, until: entry.dofollowUntil };
        const rel = profileLinkRel(isDofollow(linkState, forced, now), entry.websiteUrl, entry.team, forced);
        const type = pcopy.type[profileType(entry)];
        const comments = feedback.get(entry.id) ?? 0;
        return (
          <article key={entry.id} className="panel launch-card explore-list-card">
            <div className="explore-index muted small" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </div>
            <Link className="explore-avatar" href={href} aria-label={entry.businessName}>
              <Avatar name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} size="large" />
            </Link>
            <div className="grow explore-list-info">
              <div className="row flexwrap" style={{ gap: 7 }}>
                <h3>
                  <Link href={href}>{entry.businessName}</Link>
                </h3>
                <RankButton name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} total={entry.rp ?? 0} locale={locale} copy={rankCopy} />
                <span className="chip neutral">{type}</span>
                <SponsoredChip label={label} locale={locale} />
              </div>
              <p>{entry.description || pcopy.fallback.cardBio}</p>
              <div className="row flexwrap explore-list-meta">
                <span className="muted small">@{entry.handle}</span>
                <span className="muted small">
                  <Icon name="pin" className="sm" /> {countryLabel(entry.country, pcopy.fallback.country)}
                </span>
                {entry.category ? <span className="chip neutral">{entry.category}</span> : null}
              </div>
              <div className="row flexwrap explore-list-links">
                <Link className="btn sm" href={href}>
                  <Icon name="user" />
                  {entry.pro ? copy.explore.viewProfile : DEC17_FEED_COPY[locale].businesses.viewListing}
                </Link>
                {entry.websiteUrl ? (
                  <WebsiteLink
                    href={entry.websiteUrl}
                    label={copy.explore.visitWebsite}
                    className="btn sm"
                    rel={rel}
                    profileId={entry.id}
                    spotlight={linkSpotlight(linkState, forced, now)}
                    copy={spotlightCopy}
                  />
                ) : null}
                {own ? null : <MessageButton handle={entry.handle} name={entry.businessName} logoUrl={entry.logoUrl} locale={locale} />}
                <SaveIconButton profileId={entry.id} initialOn={saved.has(entry.id)} labels={{ save: pcopy.explore.saveProfile, saved: pcopy.header.saved }} signInHref={signIn} />
              </div>
              <div className="member-engagement explore-engagement">
                <UpvoteProfileButton
                  profileId={entry.id}
                  initialOn={marks.upvotedProfiles.has(entry.id)}
                  initialCount={entry.upvotes}
                  word={pcopy.header.upvotes}
                  wordOne={pcopy.header.upvote}
                  ariaLabel={format(pcopy.header.upvoteAria, { name: entry.businessName })}
                  ariaLabelOn={format(pcopy.header.removeUpvoteAria, { name: entry.businessName })}
                  ownTitle={pcopy.header.ownUpvote}
                  toasts={{ on: pcopy.header.upvoted, off: pcopy.header.upvoteRemoved }}
                  signInHref={signIn}
                  disabled={own}
                />
                <span className="profile-view-count" title={pcopy.header.viewsTitle}>
                  <Icon name="eye" className="sm" />
                  <b>{formatNumber(totals.get(entry.id)?.views ?? 0, locale)}</b>
                  <span>{pcopy.header.views}</span>
                </span>
                <Link className="profile-feedback-link" href={`${href}?tab=feedback#profileFeedbackPanel`} title={pcopy.header.commentsTitle}>
                  <Icon name="message" className="sm" />
                  <b>{formatNumber(comments, locale)}</b>
                  <span>{comments === 1 ? pcopy.header.comment : pcopy.header.comments}</span>
                </Link>
              </div>
            </div>
            <div className="explore-list-side">
              <ConnectionsButton
                member={{ id: entry.id, name: entry.businessName, handle: entry.handle, logoUrl: entry.logoUrl }}
                kind="followers"
                counts={{ followers: entry.followers, following: entry.following ?? 0 }}
                variant="explore"
                locale={locale}
                copy={connectionsCopy}
                rankCopy={rankCopy}
                signInHref={signIn}
              />
              {own ? (
                <Link className="btn sm" href={href}>
                  <Icon name="user" /> {pcopy.header.yourProfile}
                </Link>
              ) : (
                <FollowButton
                  profileId={entry.id}
                  initialOn={marks.following.has(entry.id)}
                  labels={{ follow: copy.feed.follow, following: copy.feed.following }}
                  signInHref={signIn}
                  toasts={{ on: pcopy.header.followingToast, off: pcopy.header.unfollowedToast, name: entry.businessName }}
                />
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
