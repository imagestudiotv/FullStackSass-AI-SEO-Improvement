import "server-only";

import Link from "next/link";

import { countryLabel } from "@/lib/club/countries";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { feedbackCounts } from "@/lib/club/feedback";
import { isDofollow, profileLinkRel, profilePath } from "@/lib/club/links";
import { profileTotals } from "@/lib/club/profile-data";
import { linkSpotlight, profileType } from "@/lib/club/profile-look";
import type { ClubCard } from "@/lib/club/profiles";
import { savedIds } from "@/lib/club/saves";
import { viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

import { Avatar } from "./avatar";
import { FollowButton, UpvoteProfileButton } from "./buttons";
import { ConnectionsButton, type ConnectionsCopy } from "./connections";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { postEngageCopy } from "./post-engage";
import { RankButton } from "./rank-button";
import { SaveIconButton } from "./save-icon-button";
import { Marked } from "./search-results";
import { WebsiteLink } from "./website-link";

import "./profile.css";
import "./network-dec8.css";

/**
 * The Businesses tab's cards (design: the directory's card, directoryCard),
 * with Explore's parts and actions (explore-page.tsx): what differs is the
 * marked words; there are no sponsored cards and no ads among results.
 */
export async function SearchBusinessCards({ locale, viewer, businesses, words, signIn }: { locale: Locale; viewer: ClubViewer; businesses: ClubCard[]; words: readonly string[]; signIn: string | null }) {
  const copy = NETWORK_COPY[locale];
  const pcopy = PROFILE_COPY[locale];
  const ids = businesses.map((business) => business.id);
  // An extra that cannot be read is left out; the results stay.
  const extra = async <T,>(work: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await work();
    } catch (error) {
      console.error("[club] a search card's extra could not be read", error);
      return fallback;
    }
  };
  const [marks, forced, totals, feedback, saved] = await Promise.all([
    viewerMarks(viewer, { profileIds: ids }),
    forceNofollowEnabled(),
    extra(() => profileTotals(ids), new Map<string, { views: number; clicks: number }>()),
    extra(() => feedbackCounts(ids), new Map<string, number>()),
    extra(() => savedIds(viewer.userId, "profile", ids), new Set<string>()),
  ]);
  const now = new Date();
  const rankCopy = postEngageCopy(locale).rank;
  const header = pcopy.header;
  const connectionsCopy: ConnectionsCopy = {
    ...pcopy.connections,
    close: pcopy.common.close,
    follow: copy.feed.follow,
    followingButton: copy.feed.following,
    yourProfile: header.yourProfile,
    followingToast: header.followingToast,
    unfollowedToast: header.unfollowedToast,
    statFollowers: copy.profile.followers,
    statFollowing: copy.profile.following,
  };
  return (
    <div className="explore-list">
      {businesses.map((entry) => {
        const href = profilePath(locale, entry.handle);
        const own = marks.own.has(entry.id);
        const linkState = { source: entry.dofollowSource, until: entry.dofollowUntil };
        const type = pcopy.type[profileType(entry)];
        const comments = feedback.get(entry.id) ?? 0;
        return (
          <article key={entry.id} className="panel launch-card explore-list-card">
            <Link className="explore-avatar" href={href} aria-label={entry.businessName}>
              <Avatar name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} size="large" />
            </Link>
            <div className="grow explore-list-info">
              <div className="row flexwrap" style={{ gap: 7 }}>
                <h3>
                  <Link href={href}>
                    <Marked text={entry.businessName} words={words} />
                  </Link>
                </h3>
                <RankButton name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} total={entry.rp ?? 0} locale={locale} copy={rankCopy} />
                <span className="chip neutral">{type}</span>
              </div>
              <p>{entry.description ? <Marked text={entry.description} words={words} /> : pcopy.fallback.cardBio}</p>
              <div className="row flexwrap explore-list-meta">
                <span className="muted small">@{entry.handle}</span>
                <span className="muted small">
                  <Icon name="pin" className="sm" /> {countryLabel(entry.country, pcopy.fallback.country)}
                </span>
                <span className="chip neutral">{entry.category || type}</span>
              </div>
              <div className="row flexwrap explore-list-links">
                <Link className="btn sm" href={href}>
                  <Icon name="user" />
                  {copy.explore.viewProfile}
                </Link>
                {entry.websiteUrl ? (
                  <WebsiteLink
                    href={entry.websiteUrl}
                    label={copy.explore.visitWebsite}
                    className="btn sm"
                    rel={profileLinkRel(isDofollow(linkState, forced, now), entry.websiteUrl, entry.team, forced)}
                    profileId={entry.id}
                    spotlight={linkSpotlight(linkState, forced, now)}
                    copy={{ paidTitle: header.spotlightPaid, badgeTitle: header.spotlightBadge, sponsored: pcopy.showcase.sponsored }}
                  />
                ) : null}
                {own ? null : <MessageButton handle={entry.handle} name={entry.businessName} logoUrl={entry.logoUrl} locale={locale} />}
                <SaveIconButton profileId={entry.id} initialOn={saved.has(entry.id)} labels={{ save: pcopy.explore.saveProfile, saved: header.saved }} signInHref={signIn} />
              </div>
              <div className="member-engagement explore-engagement">
                <UpvoteProfileButton
                  profileId={entry.id}
                  initialOn={marks.upvotedProfiles.has(entry.id)}
                  initialCount={entry.upvotes}
                  word={header.upvotes}
                  wordOne={header.upvote}
                  ariaLabel={format(header.upvoteAria, { name: entry.businessName })}
                  ariaLabelOn={format(header.removeUpvoteAria, { name: entry.businessName })}
                  ownTitle={header.ownUpvote}
                  toasts={{ on: header.upvoted, off: header.upvoteRemoved }}
                  signInHref={signIn}
                  disabled={own}
                />
                <span className="profile-view-count" title={header.viewsTitle}>
                  <Icon name="eye" className="sm" />
                  <b>{formatNumber(totals.get(entry.id)?.views ?? 0, locale)}</b>
                  <span>{header.views}</span>
                </span>
                <Link className="profile-feedback-link" href={`${href}?tab=feedback#profileFeedbackPanel`} title={header.commentsTitle}>
                  <Icon name="message" className="sm" />
                  <b>{formatNumber(comments, locale)}</b>
                  <span>{comments === 1 ? header.comment : header.comments}</span>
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
                  <Icon name="user" /> {header.yourProfile}
                </Link>
              ) : (
                <FollowButton
                  profileId={entry.id}
                  initialOn={marks.following.has(entry.id)}
                  labels={{ follow: copy.feed.follow, following: copy.feed.following }}
                  signInHref={signIn}
                  toasts={{ on: header.followingToast, off: header.unfollowedToast, name: entry.businessName }}
                />
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
