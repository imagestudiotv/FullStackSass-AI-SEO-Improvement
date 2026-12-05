import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";

import { AD_EVERY, DIRECTORY_MAX, DIRECTORY_PAGE_SIZE } from "@/lib/club/config";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { loadEngageSummary } from "@/lib/club/engage-data";
import { feedbackCounts } from "@/lib/club/feedback";
import { explorePath, isDofollow, profileLinkRel, profilePath } from "@/lib/club/links";
import { profileTotals } from "@/lib/club/profile-data";
import { linkSpotlight, profileType } from "@/lib/club/profile-look";
import { directoryCategories, isMissingClubSchema, listDirectory, type ClubCard } from "@/lib/club/profiles";
import { savedIds } from "@/lib/club/saves";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { Avatar } from "./avatar";
import { FollowButton, UpvoteProfileButton } from "./buttons";
import { ConnectionsButton, type ConnectionsCopy } from "./connections";
import { railData } from "./feed-page";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { postEngageCopy } from "./post-engage";
import { RankButton } from "./rank-button";
import { SaveIconButton } from "./save-icon-button";
import { NetworkShell, SIGN_UP_HREF, signInHref } from "./shell";
import { WebsiteLink } from "./website-link";
// The paid side (docs/network.md "Monetisation"): no ads for Pro, labelled sponsored slots.
import { networkAdFor, SponsoredChip, withSponsoredProfiles } from "./pay/sponsored";

import "./profile.css";

/**
 * /network/explore - the directory (the design's explorePage,
 * exploreListCard, directoryResults; it replaced /discover): paid plans
 * first (Daniel), then reputation, upvotes and name (lib/club/profiles.ts
 * listDirectory), 9 at a time, with search and a category filter, and the
 * feed's AdSense unit between rows.
 */

export function exploreMetadata(locale: Locale): Metadata {
  const copy = NETWORK_COPY[locale].explore;
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, ...publicPageMetadata("/network/explore", { locale }) };
}

export type ExploreSearch = { q?: string; category?: string; limit?: string };

async function tolerant<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] a directory extra could not be read", error);
    return fallback;
  }
}

export async function ExplorePage({ locale, search }: { locale: Locale; search: ExploreSearch }) {
  const copy = NETWORK_COPY[locale];
  const pcopy = PROFILE_COPY[locale];
  const q = String(search.q ?? "").trim().slice(0, 80);
  const category = String(search.category ?? "").trim().slice(0, 60);
  const limit = Math.min(DIRECTORY_MAX, Math.max(DIRECTORY_PAGE_SIZE, Number.parseInt(search.limit ?? "", 10) || DIRECTORY_PAGE_SIZE));
  const viewer = await loadViewer();
  let total = 0;
  let entries: ClubCard[] = [];
  let categories: string[] = [];
  try {
    [{ total, entries }, categories] = await Promise.all([listDirectory({ q, category: category || undefined, limit }), directoryCategories()]);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const placed = await withSponsoredProfiles(entries, !q && !category);
  const ids = placed.map(({ item }) => item.id);
  const [rails, marks, ad, forced, engage, totals, feedback, saved] = await Promise.all([
    railData(),
    viewerMarks(viewer, { profileIds: ids }),
    networkAdFor(locale, viewer),
    forceNofollowEnabled(),
    loadEngageSummary(viewer),
    tolerant(() => profileTotals(ids), new Map<string, { views: number; clicks: number }>()),
    tolerant(() => feedbackCounts(ids), new Map<string, number>()),
    tolerant(() => savedIds(viewer.userId, "profile", ids), new Set<string>()),
  ]);
  const here = explorePath(locale, { q: q || undefined, category: category || undefined });
  const signIn = viewer.signedIn ? null : signInHref(here);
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
    <NetworkShell locale={locale} viewer={viewer} active="explore" here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      <div className="page-head">
        <div>
          <div className="eyebrow">{copy.explore.eyebrow}</div>
          <h1>{copy.explore.title}</h1>
          <p>{copy.explore.subtitle}</p>
        </div>
        {viewer.signedIn ? null : (
          <a className="btn primary" href={SIGN_UP_HREF}>
            <Icon name="plus" />
            {copy.explore.joinNetwork}
          </a>
        )}
      </div>
      <div className="section-banner highlight explore-welcome">
        <div className="feature-icon">
          <Icon name="compass" />
        </div>
        <div className="grow">
          <div className="eyebrow">{copy.explore.bannerKicker}</div>
          <h2>{copy.explore.bannerTitle}</h2>
          <p>{copy.explore.bannerBody}</p>
        </div>
        {viewer.signedIn ? (
          // The shell's search modal opens on ?search=1 (cross-stream contract).
          <Link className="btn" href={`${explorePath(locale)}?search=1`} scroll={false}>
            <Icon name="search" />
            {copy.explore.find}
          </Link>
        ) : (
          <a className="btn" href={SIGN_UP_HREF}>
            <Icon name="arrow" />
            {copy.explore.joinNetwork}
          </a>
        )}
      </div>
      <form className="rgn-filters" action={explorePath(locale)} method="get" role="search">
        <label className="searchfield live-search-field">
          <Icon name="search" />
          <input id="network-search" type="search" name="q" defaultValue={q} placeholder={copy.explore.searchPlaceholder} aria-label={copy.explore.searchLabel} />
        </label>
        {categories.length > 0 ? (
          <select className="sort" name="category" defaultValue={category} aria-label={copy.explore.categoryLabel}>
            <option value="">{copy.explore.allCategories}</option>
            {categories.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        ) : null}
        <button type="submit" className="btn primary">
          {copy.explore.saveSearch}
        </button>
      </form>
      {q || category ? (
        <div className="directory-query row between">
          <span>
            {copy.explore.resultsFor} <b>{[q, category].filter(Boolean).join(" · ")}</b>
          </span>
          <Link className="textlink" href={explorePath(locale)}>
            <Icon name="close" className="sm" /> {copy.explore.clear}
          </Link>
        </div>
      ) : null}
      <div id="directoryResults">
        <div className="results-line">
          <span>
            <b style={{ color: "var(--ink)" }}>{formatNumber(total, locale)}</b> {total === 1 ? pcopy.explore.profilesOne : pcopy.explore.profilesMany} · {copy.explore.members}
          </span>
        </div>
        {placed.length === 0 ? (
          <div className="panel empty">
            <Icon name="search" />
            <h3>{pcopy.explore.noneTitle}</h3>
            <p>{pcopy.explore.noneBody}</p>
            <Link className="btn" href={explorePath(locale)}>
              {pcopy.explore.clearFilters}
            </Link>
          </div>
        ) : (
          <div className="explore-list">
            {placed.map(({ item: entry, label }, index) => {
              const href = profilePath(locale, entry.handle);
              const own = marks.own.has(entry.id);
              const linkState = { source: entry.dofollowSource, until: entry.dofollowUntil };
              const rel = profileLinkRel(isDofollow(linkState, forced, now));
              const type = pcopy.type[profileType(entry)];
              const comments = feedback.get(entry.id) ?? 0;
              return (
                <Fragment key={entry.id}>
                  <article className="panel launch-card explore-list-card">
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
                          <Icon name="pin" className="sm" /> {entry.country || pcopy.fallback.country}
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
                  {ad && (index + 1) % AD_EVERY === 0 ? <div className="rgn-ad">{ad}</div> : null}
                </Fragment>
              );
            })}
          </div>
        )}
        {total > entries.length ? (
          <div className="feed-pagination">
            <Link className="btn feed-load-button" href={explorePath(locale, { q: q || undefined, category: category || undefined, limit: limit + DIRECTORY_PAGE_SIZE })} scroll={false}>
              <Icon name="plus" className="sm" /> {copy.explore.loadMore}
            </Link>
          </div>
        ) : null}
      </div>
    </NetworkShell>
  );
}
