import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";

import { AD_EVERY, DIRECTORY_MAX, DIRECTORY_PAGE_SIZE } from "@/lib/club/config";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { explorePath, isDofollow, messagesPath, profileLinkRel, profilePath } from "@/lib/club/links";
import { directoryCategories, isMissingClubSchema, listDirectory, type ClubCard } from "@/lib/club/profiles";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import { loadEngageSummary } from "@/lib/club/engage-data";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { Avatar } from "./avatar";
import { FollowButton, UpvoteProfileButton } from "./buttons";
import { railData } from "./feed-page";
import { Icon } from "./icon";
import { NetworkShell, SIGN_UP_HREF, signInHref } from "./shell";
// The paid side (docs/network.md "Monetisation"): no ads for Pro, labelled sponsored slots.
import { networkAdFor, SponsoredChip, withSponsoredProfiles } from "./pay/sponsored";

/**
 * /network/explore - the directory (the design's explorePage, which
 * replaces /discover): paid plans first, then the most upvoted (lib/club/
 * profiles.ts listDirectory), with search and a category filter, and the
 * feed's AdSense unit between rows.
 */

export function exploreMetadata(locale: Locale): Metadata {
  const copy = NETWORK_COPY[locale].explore;
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, ...publicPageMetadata("/network/explore", { locale }) };
}

export type ExploreSearch = { q?: string; category?: string; limit?: string };

export async function ExplorePage({ locale, search }: { locale: Locale; search: ExploreSearch }) {
  const copy = NETWORK_COPY[locale];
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
  const [rails, marks, ad, forced, engage] = await Promise.all([
    railData(),
    viewerMarks(viewer, { profileIds: placed.map(({ item }) => item.id) }),
    networkAdFor(locale, viewer),
    forceNofollowEnabled(),
    loadEngageSummary(viewer),
  ]);
  const here = explorePath(locale, { q: q || undefined, category: category || undefined });
  const signIn = viewer.signedIn ? null : signInHref(here);
  const now = new Date();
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
          <a className="btn" href="#network-search">
            <Icon name="search" />
            {copy.explore.find}
          </a>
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
            <b style={{ color: "var(--ink)" }}>{total === 1 ? copy.explore.resultsOne : format(copy.explore.resultsMany, { count: formatNumber(total, locale) })}</b> · {copy.explore.members}
          </span>
        </div>
        {placed.length === 0 ? (
          <div className="panel empty">
            <Icon name="search" />
            <h3>{copy.explore.noneTitle}</h3>
            <p>{copy.explore.noneBody}</p>
          </div>
        ) : (
          <div className="explore-list">
            {placed.map(({ item: entry, label }, index) => {
              const href = profilePath(locale, entry.handle);
              const own = marks.own.has(entry.id);
              const rel = profileLinkRel(isDofollow({ source: entry.dofollowSource, until: entry.dofollowUntil }, forced, now));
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
                        {entry.category ? <span className="chip neutral">{entry.category}</span> : null}
                        <SponsoredChip label={label} locale={locale} />
                      </div>
                      {entry.description ? <p>{entry.description}</p> : null}
                      <div className="row flexwrap explore-list-meta">
                        <span className="muted small">@{entry.handle}</span>
                        {entry.country ? (
                          <span className="muted small">
                            <Icon name="pin" className="sm" /> {entry.country}
                          </span>
                        ) : null}
                      </div>
                      <div className="row flexwrap explore-list-links">
                        <Link className="btn sm" href={href}>
                          <Icon name="user" />
                          {copy.explore.viewProfile}
                        </Link>
                        {entry.websiteUrl ? (
                          <a className="btn sm" href={entry.websiteUrl} target="_blank" rel={rel} data-club-click={entry.id}>
                            {copy.explore.visitWebsite} <Icon name="external" className="sm" />
                          </a>
                        ) : null}
                        {own ? null : (
                          <Link className="post-message" href={signIn ?? messagesPath(entry.handle)} title={format(copy.feed.messageTo, { name: entry.businessName })}>
                            <Icon name="message" />
                            <span>{copy.feed.message}</span>
                          </Link>
                        )}
                      </div>
                      <div className="member-engagement explore-engagement">
                        <UpvoteProfileButton
                          profileId={entry.id}
                          initialOn={marks.upvotedProfiles.has(entry.id)}
                          initialCount={entry.upvotes}
                          word={copy.explore.upvotes}
                          ariaLabel={format(copy.explore.upvoteAria, { name: entry.businessName })}
                          signInHref={signIn}
                          disabled={own}
                        />
                      </div>
                    </div>
                    <div className="explore-list-side">
                      <span className="launch-vote explore-followers">
                        <Icon name="users" />
                        <b>{formatNumber(entry.followers, locale)}</b>
                        <span>{copy.explore.followers}</span>
                      </span>
                      {own ? null : (
                        <FollowButton profileId={entry.id} initialOn={marks.following.has(entry.id)} labels={{ follow: copy.feed.follow, following: copy.feed.following }} signInHref={signIn} />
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
