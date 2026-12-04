import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { loadProfile, profileEngagement, profileMetadata, ProfileView } from "@/app/(marketing)/discover/[slug]/profile-view";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { listFeed, type FeedPost } from "@/lib/club/feed";
import { displayHost } from "@/lib/club/handles";
import { EDIT_PROFILE_PATH, isDofollow, messagesPath, profileLinkRel, profilePath } from "@/lib/club/links";
import { getProfileByHandle, isMissingClubSchema, type ClubProfilePage } from "@/lib/club/profiles";
import { timeAgo } from "@/lib/club/time";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import { loadEngageSummary, postExtras, profileExtras } from "@/lib/club/engage-data";
import { achievementsFor } from "@/lib/club/engage-rules";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { SITE_OPEN_GRAPH } from "@/lib/seo/page-metadata";
import { SHARE_IMAGE } from "@/lib/share-image";

import { AchievementGrid } from "./achievements";
import { Avatar } from "./avatar";
import { SaveButton } from "./engage-buttons";
import { EngageIcon } from "./engage-icon";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { RankTag } from "./rank";
import { RankButton } from "./rank-button";
import { CopyLinkButton, FollowButton, UpvoteProfileButton } from "./buttons";
import { railData } from "./feed-page";
import { Icon } from "./icon";
import { PostCard } from "./post-card";
import { NetworkShell, signInHref } from "./shell";
// The paid side (docs/network.md "Monetisation"): view count, Pro contact options and showcase, the owner's link boost.
import { ProfileExtras } from "./pay/profile-extras";

/**
 * /@<handle> (rewritten to /network/u/<handle>; lib/seo/network-routes.ts):
 * one profile, from the design's profilePage - the cover, the logo, the
 * actions (Follow, Message, Copy link), the stats, the upvote, About and the
 * profile's posts. A hidden profile is a 404 for everyone but its owners. An
 * address that is only a Customer Stories profile (the old /discover/<slug>)
 * still shows that showcase.
 */

const findProfile = cache(async (handle: string): Promise<ClubProfilePage | null> => {
  try {
    return await getProfileByHandle(handle.toLowerCase());
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return null;
  }
});

function alternates(handle: string): Record<string, string> {
  const map: Record<string, string> = Object.fromEntries(LOCALES.map((locale) => [locale, profilePath(locale, handle)]));
  map["x-default"] = profilePath(DEFAULT_LOCALE, handle);
  return map;
}

export async function profilePageMetadata(locale: Locale, handle: string): Promise<Metadata> {
  const copy = NETWORK_COPY[locale];
  const profile = await findProfile(handle);
  if (!profile || profile.visibility !== "visible") {
    const story = profile ? null : await loadProfile(locale, handle.toLowerCase());
    return story ? profileMetadata(story, locale) : { title: copy.profile.notFound, robots: { index: false } };
  }
  const canonical = profilePath(locale, profile.handle);
  return {
    title: { absolute: `${profile.businessName} (@${profile.handle}) | RepGet Network` },
    description: format(copy.profile.metaDescription, { name: profile.businessName, description: profile.description ?? copy.explore.subtitle }).slice(0, 300),
    alternates: { canonical, languages: alternates(profile.handle) },
    openGraph: { ...SITE_OPEN_GRAPH, images: profile.logoUrl?.startsWith("https://") ? [{ url: profile.logoUrl, alt: profile.businessName }] : [SHARE_IMAGE], url: canonical },
  };
}

export async function ProfilePage({ locale, handle }: { locale: Locale; handle: string }) {
  const copy = NETWORK_COPY[locale];
  const profile = await findProfile(handle);
  if (!profile) {
    // The old customer directory's businesses (/discover/<slug> -> /@<slug>) without a Network profile.
    const story = await loadProfile(locale, handle.toLowerCase());
    if (!story) notFound();
    return <ProfileView profile={story} locale={locale} initial={await profileEngagement(story.postId)} />;
  }
  const viewer = await loadViewer();
  const owner = viewer.profiles.some((own) => own.id === profile.id);
  if (profile.visibility !== "visible" && !owner) notFound();

  let posts: FeedPost[] = [];
  try {
    posts = await listFeed({ sort: "latest", limit: 20, profileId: profile.id });
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const [rails, marks, forced, story, extras, mine, engage] = await Promise.all([
    railData(),
    viewerMarks(viewer, { postIds: posts.map((post) => post.id), profileIds: [profile.id] }),
    forceNofollowEnabled(),
    loadProfile(locale, profile.handle).catch(() => null),
    postExtras(posts, viewer),
    profileExtras(profile.id, viewer),
    loadEngageSummary(viewer),
  ]);
  // Network wave 2: reputation, verified domain, achievements, saved.
  const engageCopy = ENGAGE_COPY[locale];
  const cardEngage = postEngageCopy(locale);
  const achievements = mine.stats ? achievementsFor(mine.stats) : [];
  const now = new Date();
  const here = profilePath(locale, profile.handle);
  const signIn = viewer.signedIn ? null : signInHref(here);
  const dofollow = isDofollow({ source: profile.dofollowSource, until: profile.dofollowUntil }, forced, now);
  const rel = profileLinkRel(dofollow);
  const website = profile.websiteUrl;
  return (
    <NetworkShell locale={locale} viewer={viewer} active={owner ? "profile" : "none"} here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      {profile.visibility !== "visible" ? (
        <div className="notice" role="status">
          <Icon name="hide" /> {copy.profile.hiddenNotice}{" "}
          <Link className="textlink" href={EDIT_PROFILE_PATH}>
            {copy.profile.edit}
          </Link>
        </div>
      ) : null}
      <div className="panel profile-header member-profile-header">
        <div className="profile-cover cover0">
          <div className="cover-shape" />
          <span className="cover-brand">{profile.businessName}</span>
        </div>
        <div className="profile-header-body">
          <div className="profile-topline">
            <div className="profile-avatar-wrap">
              <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} size="xlarge" />
            </div>
            <div className="profile-actions">
              {owner ? (
                <Link className="btn" href={EDIT_PROFILE_PATH}>
                  <Icon name="edit" />
                  {copy.profile.edit}
                </Link>
              ) : (
                <>
                  <FollowButton profileId={profile.id} initialOn={marks.following.has(profile.id)} labels={{ follow: copy.feed.follow, following: copy.feed.following }} signInHref={signIn} small={false} />
                  <Link className="btn" href={signIn ?? messagesPath(profile.handle)}>
                    <Icon name="message" />
                    {copy.feed.message}
                  </Link>
                  <SaveButton targetType="profile" targetId={profile.id} initialOn={mine.saved} labels={cardEngage.save} signInHref={signIn} className="btn" />
                </>
              )}
              <CopyLinkButton path={here} label={copy.profile.copyLink} copiedLabel={copy.profile.linkCopied} className="btn profile-copy-btn" icon="link" />
            </div>
          </div>
          <h1>
            {profile.businessName} <RankButton name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} total={mine.rp} locale={locale} copy={cardEngage.rank} />
            {mine.verified ? (
              <span className="verified" title={engageCopy.verify.chipTitle}>
                <Icon name="badge" />
              </span>
            ) : null}
          </h1>
          <div className="profile-sub">
            <span>@{profile.handle}</span>
            {profile.category ? (
              <>
                <span>·</span>
                <span>{profile.category}</span>
              </>
            ) : null}
            {profile.country ? (
              <>
                <span>·</span>
                <span className="row" style={{ gap: 3 }}>
                  <Icon name="pin" className="sm" />
                  {profile.country}
                </span>
              </>
            ) : null}
          </div>
          {profile.description ? <p className="profile-bio">{profile.description}</p> : null}
          <div className="rp-profile-level">
            <RankTag total={mine.rp} copy={engageCopy} />
            {mine.verified ? (
              <span className="chip green" title={engageCopy.verify.chipTitle}>
                <Icon name="shield" className="sm" /> {engageCopy.verify.chip}
              </span>
            ) : null}
          </div>
          <div className="profile-statline profile-social-stats">
            <span className="profile-stat-button">
              <b>{formatNumber(profile.followers, locale)}</b> {copy.profile.followers}
            </span>
            <span className="profile-stat-button">
              <b>{formatNumber(profile.following, locale)}</b> {copy.profile.following}
            </span>
            <a className="profile-stat-button" href="#profile-posts">
              <b>{formatNumber(profile.posts, locale)}</b> {copy.profile.posts}
            </a>
            <span>
              <Icon name="calendar" className="sm" /> {format(copy.profile.joined, { date: formatDate(profile.createdAt, locale, { month: "short", year: "numeric" }) })}
            </span>
            {website ? (
              <a className="btn primary sm" href={website} target="_blank" rel={rel} data-club-click={profile.id}>
                {copy.explore.visitWebsite} <Icon name="external" className="sm" />
              </a>
            ) : null}
          </div>
          <div className="profile-metrics-line member-engagement">
            <UpvoteProfileButton
              profileId={profile.id}
              initialOn={marks.upvotedProfiles.has(profile.id)}
              initialCount={profile.upvotes}
              word={copy.explore.upvotes}
              ariaLabel={format(copy.explore.upvoteAria, { name: profile.businessName })}
              signInHref={signIn}
              disabled={owner}
            />
          </div>
        </div>
        <div className="tabs">
          <a className="active" href="#profile-about">
            {copy.profile.overview}
          </a>
          <a href="#profile-posts">
            {copy.profile.postsTab} {profile.posts ? <span className="profile-tab-count">{profile.posts}</span> : null}
          </a>
          {achievements.length ? <a href="#profile-achievements">{engageCopy.achievements.title}</a> : null}
        </div>
      </div>
      <div className="profile-grid member-profile-grid">
        <section className="stack">
          <div className="panel pad" id="profile-about">
            <div className="section-head">
              <h3>{format(copy.profile.about, { name: profile.businessName })}</h3>
            </div>
            {(profile.about ?? profile.description ?? "")
              .split(/\n{2,}/)
              .filter(Boolean)
              .map((paragraph, index) => (
                <p key={index} className="sub" style={{ lineHeight: 1.75, whiteSpace: "pre-line" }}>
                  {paragraph}
                </p>
              ))}
            {website ? (
              <>
                <div className="divider" />
                <div className="row between flexwrap">
                  <span className="muted small">{copy.profile.website}</span>
                  <a className="textlink" href={website} target="_blank" rel={rel} data-club-click={profile.id}>
                    {displayHost(website)} <Icon name="external" className="sm" />
                  </a>
                </div>
              </>
            ) : null}
            {story ? (
              <>
                <div className="divider" />
                <Link className="textlink" href={story.storyHref}>
                  {copy.profile.caseStudy} <Icon name="arrow" className="sm" />
                </Link>
              </>
            ) : null}
          </div>
          <ProfileExtras profileId={profile.id} businessName={profile.businessName} locale={locale} owner={owner} dofollow={dofollow} forced={forced} />
          {achievements.length ? (
            <div className="panel pad rp-profile-achievements" id="profile-achievements">
              <div className="section-head">
                <h3>{owner ? engageCopy.rp.yourAchievements : engageCopy.achievements.title}</h3>
              </div>
              <AchievementGrid
                owner={{ name: profile.businessName, handle: profile.handle, logoUrl: profile.logoUrl }}
                items={achievements}
                copy={{ ...engageCopy.achievements, close: engageCopy.common.close }}
                locale={locale}
                onlyEarned={!owner}
                showOpener
              />
              {owner ? (
                <>
                  <div className="divider" />
                  <Link className="btn soft" href={ENGAGE_PATHS.reputation}>
                    <EngageIcon name="award" /> {engageCopy.rp.viewProgress}
                  </Link>
                </>
              ) : null}
            </div>
          ) : null}
          <div className="section-head" id="profile-posts">
            <h3>{copy.profile.recent}</h3>
          </div>
          {posts.length === 0 ? <p className="muted">{copy.profile.noPosts}</p> : null}
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              locale={locale}
              copy={copy.feed}
              when={timeAgo(post.createdAt, now, copy.feed)}
              upvoted={marks.upvotedPosts.has(post.id)}
              following={marks.following.has(profile.id)}
              own={owner}
              signIn={signIn}
              engage={postEngageProps(post, extras, locale, now, cardEngage)}
            />
          ))}
        </section>
      </div>
    </NetworkShell>
  );
}
