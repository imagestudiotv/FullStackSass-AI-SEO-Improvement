import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Fragment, type ReactNode } from "react";

import { loadProfile, profileEngagement, profileMetadata, ProfileView } from "@/app/(marketing)/discover/[slug]/profile-view";
import { loadCompletion } from "@/lib/club/completion";
import type { Completion } from "@/lib/club/completion-rules";
import { countryLabel } from "@/lib/club/countries";
import { forceNofollowEnabled } from "@/lib/club/dofollow";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import { loadEngageSummary, postExtras, profileExtras } from "@/lib/club/engage-data";
import { achievementsFor } from "@/lib/club/engage-rules";
import { connectionMarks } from "@/lib/club/business-connections";
import { AD_EVERY, AD_FIRST } from "@/lib/club/config";
import { NOT_CONNECTED, type ConnectionMark } from "@/lib/club/connection-rules";
import { listFeed, type FeedPost } from "@/lib/club/feed";
import { feedbackCounts, listFeedback } from "@/lib/club/feedback";
import { countLive, feedbackThreads, type FeedbackNode } from "@/lib/club/feedback-rules";
import { displayHost } from "@/lib/club/handles";
import { EDIT_PROFILE_PATH, explorePath, feedPath, isDofollow, linkFollowed, OFFER_REL, profileLinkRel, profileOtherLinkRel, profilePath, SOCIAL_REL, UGC_REL } from "@/lib/club/links";
import { ANALYTICS_PATH, CLUB_PRODUCTS, formatEuro, PROMOTE_PATH } from "@/lib/club/pay-config";
import { payMethodsFor, type PayMethods } from "@/lib/club/pay-prices";
import { NOT_PRO, proState } from "@/lib/club/pro";
import { reframeSource } from "@/lib/club/profile-crop";
import { profileMedia, profileTotals, type ProfileMedia } from "@/lib/club/profile-data";
import { linkSpotlight, profileColor, profileType } from "@/lib/club/profile-look";
import { absoluteShareUrl, feedSlots } from "@/lib/club/post-rules";
import { getProfileByHandle, isMissingClubSchema, type ClubProfilePage } from "@/lib/club/profiles";
import { earnedKeys } from "@/lib/club/reputation";
import { onWebsite, shortLinkPath } from "@/lib/club/socials";
import { getContacts, listShowcase, showcaseActive, type Contacts, type ShowcaseItem } from "@/lib/club/showcase";
import { timeAgo } from "@/lib/club/time";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC15_NETWORK_COPY } from "@/lib/i18n/dec15-c";
import { NETWORK_PROFILE_DEC17_COPY } from "@/lib/i18n/dec17-network-profile";
import { NETWORK_SEARCH_COPY } from "@/lib/i18n/dec17-network-search";
import { DEC18_NETWORK_COPY } from "@/lib/i18n/dec18-network";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { NETWORK_DEC8_COPY } from "@/lib/i18n/network-dec8";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";
import { storedImagePath } from "@/lib/images/storage";
import { SITE_OPEN_GRAPH } from "@/lib/seo/page-metadata";
import { SHARE_IMAGE } from "@/lib/share-image";

import { AchievementGrid } from "./achievements";
import { ActAsButton } from "./act-as";
import { Avatar } from "./avatar";
import { CopyLinkButton, FollowButton, UpvoteProfileButton } from "./buttons";
import { Composer } from "./composer";
import { ConnectionsButton, type ConnectionsCopy } from "./connections";
import { ContactButton, ContactCard, type ContactCopy } from "./contact";
import { EngageIcon } from "./engage-icon";
import { railData } from "./feed-page";
import { FeedbackPanel, type FeedbackView } from "./feedback";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { PassportButton } from "./passport-button";
// The paid side (docs/network.md "Monetisation"): the view count and the owner's link boost.
import { ProfileExtras } from "./pay/profile-extras";
import { networkAdFor } from "./pay/sponsored";
import { ProfileBack } from "./profile-back";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { ProfileFocus } from "./profile-focus";
import { ImagePencil } from "./profile-image";
import { notFoundLocale } from "./profile-not-found";
import { CompletionPanel, InsightsPanel, ProfileRpSummary } from "./profile-parts";
import { EditProfileModal } from "./profile-form";
import { RankTag, ShieldCheck } from "./rank";
import { RankButton } from "./rank-button";
import { CoverPicture } from "./remote-picture";
import { ShareMenu } from "./share-menu";
import { ShowcasePanel, type ShowcaseCopy } from "./showcase-panel";
import { NetworkShell, SIGN_UP_HREF, signInHref } from "./shell";
import { SocialCard } from "./socials";
import { WebsiteLink } from "./website-link";

import "./profile.css";
import "./network-passport.css";
import "./network-dec18.css";

/**
 * /@<handle> (rewritten to /network/u/<handle>; lib/seo/network-routes.ts):
 * one profile, from the design's profilePage, its header the dark "Business
 * Passport" since 16 Dec 2026 (network-passport.css) - the cover (colour or
 * uploaded) and logo with the owner's pencils, the actions, the counts
 * (followers / following open the connections modal, views, comments),
 * the upvote, and the tabs (?tab=): Overview, Posts, Products & services,
 * Achievements, Feedback and the owner's Insights; the reputation card and
 * Socials on the right. A hidden profile is a 404 for everyone but its
 * owners. An address that is only a Customer Stories profile (the old
 * /discover/<slug>) still shows that showcase.
 */

export const PROFILE_TABS = ["overview", "posts", "services", "achievements", "feedback", "insights"] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** A profile an administrator removed (spam) is not found, for everyone (its old story page, if any, answers instead). */
const findProfile = cache(async (handle: string): Promise<ClubProfilePage | null> => {
  try {
    const profile = await getProfileByHandle(handle.toLowerCase());
    return profile?.visibility === "removed" ? null : profile;
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return null;
  }
});

/** A read that may fail before the profile stream's migration: the page renders without it. */
async function tolerant<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] a profile extra could not be read", error);
    return fallback;
  }
}

function alternates(handle: string): Record<string, string> {
  const map: Record<string, string> = Object.fromEntries(LOCALES.map((locale) => [locale, profilePath(locale, handle)]));
  map["x-default"] = profilePath(DEFAULT_LOCALE, handle);
  return map;
}

export async function profilePageMetadata(locale: Locale, handle: string): Promise<Metadata> {
  const copy = NETWORK_COPY[locale];
  const profile = await findProfile(handle);
  if (!profile || profile.visibility !== "visible" || profile.listed === false) {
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

function tabHref(here: string, tab: ProfileTab, hash = ""): string {
  return `${here}${tab === "overview" ? "" : `?tab=${tab}`}${hash}`;
}

function feedbackViews(nodes: FeedbackNode[], locale: Locale): FeedbackView[] {
  return nodes.map((node) => ({
    id: node.id,
    gone: node.gone,
    body: node.body,
    when: formatDate(new Date(node.createdAt), locale, { day: "numeric", month: "short" }),
    upvotes: node.upvotes,
    upvoted: node.upvoted,
    own: node.own,
    manage: node.manage ?? node.own,
    author: { handle: node.author.handle, businessName: node.author.businessName, logoUrl: node.author.logoUrl, href: profilePath(locale, node.author.handle), rp: node.author.rp },
    children: feedbackViews(node.children, locale),
  }));
}

export async function ProfilePage({ locale, handle, tab: wantedTab, paid }: { locale: Locale; handle: string; tab?: string; paid?: string }) {
  const copy = NETWORK_COPY[locale];
  const pcopy = PROFILE_COPY[locale];
  const d17 = NETWORK_PROFILE_DEC17_COPY[locale];
  const profile = await findProfile(handle);
  if (!profile) {
    // The old customer directory's businesses (/discover/<slug> -> /@<slug>) without a Network profile.
    const story = await loadProfile(locale, handle.toLowerCase());
    if (!story) {
      notFoundLocale().locale = locale;
      notFound();
    }
    return <ProfileView profile={story} locale={locale} initial={await profileEngagement(story.postId)} />;
  }
  const viewer = await loadViewer();
  // The page is its owner's while they act as it; another of their profiles sees it like any business (18 Dec 2026).
  const owner = viewer.acting?.id === profile.id;
  const account = viewer.profiles.some((own) => own.id === profile.id);
  // Hidden, or not listed (lib/club/listing.ts: no members left, a social-network page): only its account sees it.
  if ((profile.visibility !== "visible" || profile.listed === false) && !account) {
    notFoundLocale().locale = locale;
    notFound();
  }

  let posts: FeedPost[] = [];
  try {
    posts = await listFeed({ sort: "latest", limit: 20, profileId: profile.id });
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const noMedia: ProfileMedia = { coverUrl: null, socials: {}, links: [] };
  const [rails, marks, forced, story, extras, mine, engage, media, contacts, totals, feedbackRows, feedbackCount, showcase, pro, connections, ad] = await Promise.all([
    railData(),
    viewerMarks(viewer, { postIds: posts.map((post) => post.id), profileIds: [profile.id] }),
    forceNofollowEnabled(),
    loadProfile(locale, profile.handle).catch(() => null),
    postExtras(posts, viewer),
    profileExtras(profile.id, viewer),
    loadEngageSummary(viewer),
    tolerant(() => profileMedia(profile.id), noMedia),
    tolerant<Contacts | null>(() => getContacts(profile.id), null),
    tolerant(async () => (await profileTotals([profile.id])).get(profile.id) ?? { views: 0, clicks: 0 }, { views: 0, clicks: 0 }),
    tolerant(() => listFeedback(profile.id, { userId: viewer.userId, profileIds: viewer.acting ? [viewer.acting.id] : [], manageIds: viewer.profiles.map((own) => own.id) }), []),
    tolerant(async () => (await feedbackCounts([profile.id])).get(profile.id) ?? 0, 0),
    tolerant(async () => ({ active: await showcaseActive(profile.id), items: await listShowcase(profile.id) }), { active: false, items: [] as ShowcaseItem[] }),
    tolerant(() => proState(profile.id), NOT_PRO),
    tolerant(() => connectionMarks(owner ? null : (viewer.acting?.id ?? null), [profile.id]), new Map<string, ConnectionMark>()),
    wantedTab === "posts" && !account ? networkAdFor(locale, viewer) : Promise.resolve(null),
  ]);
  const [completion, rewardEarned, methods]: [Completion | null, boolean, PayMethods] = owner
    ? await Promise.all([
        tolerant(() => loadCompletion(profile.id), null),
        tolerant(async () => (await earnedKeys(profile.id, ["profile_complete"])).has("profile_complete"), false),
        Promise.resolve(tolerant(async () => payMethodsFor("showcase"), { card: false, paypal: false, credits: false })),
      ])
    : [null, false, { card: false, paypal: false, credits: false }];

  const engageCopy = ENGAGE_COPY[locale];
  const cardEngage = postEngageCopy(locale);
  const rankCopy = cardEngage.rank;
  const achievements = mine.stats ? achievementsFor(mine.stats) : [];
  const now = new Date();
  const here = profilePath(locale, profile.handle);
  const signIn = viewer.signedIn ? null : signInHref(here);
  const linkState = { source: profile.dofollowSource, until: profile.dofollowUntil };
  const dofollow = isDofollow(linkState, forced, now);
  const rel = profileLinkRel(dofollow, profile.websiteUrl, profile.team, forced);
  // RepGet's own profiles: every link they show is followed (16 Dec 2026), not only the website's.
  const otherRel = (usual: string) => profileOtherLinkRel(usual, profile.team, forced);
  const spotlight = linkSpotlight(linkState, forced, now);
  const spotlightCopy = { paidTitle: pcopy.header.spotlightPaid, badgeTitle: pcopy.header.spotlightBadge, sponsored: pcopy.showcase.sponsored };
  const website = profile.websiteUrl;
  const member = { name: profile.businessName, handle: profile.handle, logoUrl: profile.logoUrl };
  // The owner's Edit profile links open the design's profile modal in place (profile-form.tsx EditProfileModal).
  const editHref = "#edit-profile";
  const showServices = showcase.active || owner;
  const tabs: ProfileTab[] = ["overview", "posts", ...(showServices ? (["services"] as const) : []), "achievements", "feedback", ...(owner ? (["insights"] as const) : [])];
  const tab: ProfileTab = tabs.includes(wantedTab as ProfileTab) ? (wantedTab as ProfileTab) : "overview";
  const threads = feedbackViews(feedbackThreads(feedbackRows), locale);
  const liveFeedback = feedbackRows.length ? countLive(feedbackThreads(feedbackRows)) : feedbackCount;
  const type = pcopy.type[profileType(profile)];
  const color = profileColor(profile.handle);
  const tabLabels: Record<ProfileTab, string> = { overview: pcopy.tabs.overview, posts: pcopy.tabs.posts, services: pcopy.tabs.services, achievements: pcopy.tabs.achievements, feedback: pcopy.tabs.feedback, insights: pcopy.tabs.insights };

  const websiteRow: ReactNode = website ? <WebsiteLink href={website} label={displayHost(website)} className="textlink" rel={rel} profileId={profile.id} spotlight={spotlight} copy={spotlightCopy} /> : null;
  const contactCopy: ContactCopy = { ...pcopy.contact, close: pcopy.common.close, generic: pcopy.common.generic };
  const contactDetails = { email: contacts?.email ?? null, phone: contacts?.phone ?? null, contactUrl: contacts?.contactUrl ?? null, bookingUrl: contacts?.bookingUrl ?? null, linkRel: otherRel(UGC_REL) };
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
  const showcaseCopy: ShowcaseCopy = { ...pcopy.showcase, close: pcopy.common.close, generic: pcopy.common.generic, imageErrors: pcopy.image.errors, bad: pcopy.image.bad };
  const imageCopy = { ...pcopy.image, close: pcopy.common.close, generic: pcopy.common.generic, crop: DEC12_NETWORK_COPY[locale].images };
  // "Reposition" only for pictures in the profile's own folder (not a team logo or one set from an address).
  const coverSource = reframeSource(profile.id, { shown: media.coverUrl, kept: media.coverSourceUrl, crop: media.coverCrop }, storedImagePath);
  const logoSource = reframeSource(profile.id, { shown: profile.logoUrl, kept: media.logoSourceUrl, crop: media.logoCrop }, storedImagePath);
  const feedbackCopy = { ...pcopy.feedback, generic: pcopy.common.generic, signin: pcopy.common.signin, close: pcopy.common.close };
  const me = viewer.acting ? { name: viewer.acting.businessName, handle: viewer.acting.handle, logoUrl: viewer.acting.logoUrl } : null;
  const showcaseMember = { id: profile.id, ...member, rp: mine.rp, href: here, offerRel: otherRel(OFFER_REL) };
  const showcaseItems = showcase.items.map((item) => ({ ...item }));
  const price = formatEuro(CLUB_PRODUCTS.showcase.cents, locale);
  // The rail's "Your reputation" is the acting profile's: the same card when the owner looks at that profile.
  const railHasReputation = owner && viewer.acting?.id === profile.id;

  const plainCover = (
    <>
      <div className="cover-shape" />
      <span className="cover-brand">{profile.businessName}</span>
    </>
  );
  // At the top of the page, so never lazy; a website's own picture that does not load leaves the plain cover.
  const coverPicture = media.coverUrl ? (
    <CoverPicture key={media.coverUrl} className="member-cover-image" src={media.coverUrl} alt={format(pcopy.image.coverAlt, { name: profile.businessName })} fallback={plainCover} />
  ) : (
    plainCover
  );
  const coverView = (
    <div className={`profile-cover cover${color}`}>
      {coverPicture}
    </div>
  );
  const postCard = (post: FeedPost) => (
    <PostCard
      key={post.id}
      post={post}
      locale={locale}
      copy={copy.feed}
      when={timeAgo(post.createdAt, now, copy.feed)}
      upvoted={marks.upvotedPosts.has(post.id)}
      following={marks.following.has(profile.id)}
      own={owner}
      manage={account}
      signIn={signIn}
      engage={postEngageProps(post, extras, locale, now, cardEngage)}
    />
  );
  const feedbackPanel = (preview: boolean) => (
    <FeedbackPanel
      profileId={profile.id}
      profileName={profile.businessName}
      owner={owner}
      me={me}
      threads={threads}
      count={liveFeedback}
      preview={preview}
      allHref={tabHref(here, "feedback", "#profileFeedbackPanel")}
      locale={locale}
      copy={feedbackCopy}
      rankCopy={rankCopy}
      signInHref={signIn}
    />
  );
  const showcasePanel = (featured: boolean) => (
    <ShowcasePanel
      member={showcaseMember}
      owner={owner}
      active={showcase.active}
      featured={featured}
      items={showcaseItems}
      price={price}
      methods={methods}
      servicesHref={tabHref(here, "services")}
      locale={locale}
      copy={showcaseCopy}
      rankCopy={rankCopy}
    />
  );
  const followButton = (
    <FollowButton
      profileId={profile.id}
      initialOn={marks.following.has(profile.id)}
      labels={{ follow: copy.feed.follow, following: copy.feed.following }}
      signInHref={signIn}
      small={false}
      toasts={{ on: pcopy.header.followingToast, off: pcopy.header.unfollowedToast, name: profile.businessName }}
    />
  );

  return (
    <NetworkShell locale={locale} viewer={viewer} active={owner ? "profile" : "explore"} here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      {profile.visibility !== "visible" ? (
        <div className="notice" role="status">
          <Icon name="hide" /> {copy.profile.hiddenNotice}{" "}
          <a className="textlink" href={owner ? editHref : `${EDIT_PROFILE_PATH}?id=${profile.id}`}>
            {copy.profile.edit}
          </a>
        </div>
      ) : null}
      {account && !owner ? (
        <div className="notice rgn-yours">
          <span>{format(DEC18_NETWORK_COPY[locale].profile.yours, { name: profile.businessName })}</span>
          <ActAsButton profileId={profile.id} name={profile.businessName} label={format(DEC18_NETWORK_COPY[locale].profile.actAs, { name: profile.businessName })} copy={NETWORK_DEC8_COPY[locale].switcher} />
        </div>
      ) : null}
      {owner ? (
        <EditProfileModal
          title={pcopy.edit.modalTitle}
          sub={pcopy.edit.modalSub}
          closeLabel={pcopy.common.close}
          pathTemplate={profilePath(locale, "HANDLE")}
          profileId={profile.id}
          visible={profile.visibility === "visible"}
          initial={{
            businessName: profile.businessName,
            handle: profile.handle,
            description: profile.description ?? "",
            about: profile.about ?? "",
            websiteUrl: profile.websiteUrl ?? "",
            category: profile.category ?? "",
            country: profile.country ?? "",
            email: contacts?.email ?? "",
          }}
          links={media.links}
          socials={media.socials}
          pro={pro.pro}
          images={{ logoUrl: profile.logoUrl ?? null, coverUrl: media.coverUrl, logoSource, coverSource }}
          openTo={{ values: media.openTo ?? [], ...NETWORK_PROFILE_DEC17_COPY[locale].openTo, options: NETWORK_SEARCH_COPY[locale].intents }}
          extra={DEC12_NETWORK_COPY[locale]}
          copy={{
            ...pcopy.edit,
            handle: copy.edit.handle,
            save: copy.edit.save,
            saved: copy.edit.saved,
            hide: copy.edit.hide,
            show: copy.edit.show,
            generic: pcopy.common.generic,
            errors: { ...pcopy.edit.errors },
          }}
        />
      ) : null}
      {paid === "success" && account ? (
        <div className="notice" role="status">
          <Icon name="checkcircle" /> {pcopy.showcase.checkout.paid}
        </div>
      ) : null}
      <ProfileBack href={explorePath(locale)} label={d17.back} searchLabel={d17.backToSearch} />
      <div className="panel profile-header member-profile-header n17-passport">
        <div className={`profile-cover cover${color}`}>
          {coverPicture}
          {owner ? <ImagePencil profileId={profile.id} kind="cover" hasImage={Boolean(media.coverUrl)} source={coverSource} preview={coverView} copy={{ ...imageCopy, pencil: pcopy.header.editCover }} /> : null}
        </div>
        <div className="profile-header-body">
          <div className="profile-topline">
            <div className="profile-avatar-wrap">
              <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} size="xlarge" />
              {owner ? (
                <ImagePencil
                  profileId={profile.id}
                  kind="logo"
                  hasImage={Boolean(profile.logoUrl)}
                  source={logoSource}
                  preview={<Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} size="xlarge" />}
                  copy={{ ...imageCopy, pencil: pcopy.header.editLogo }}
                />
              ) : null}
            </div>
            <div className="profile-actions">
              {owner ? (
                <>
                  <a className="btn" href={editHref}>
                    <Icon name="edit" />
                    {copy.profile.edit}
                  </a>
                  <Link className="btn primary" href={`${PROMOTE_PATH}?id=${profile.id}`}>
                    <Icon name="rocket" />
                    {pcopy.header.promote}
                  </Link>
                </>
              ) : (
                <>
                  {followButton}
                  <MessageButton handle={profile.handle} name={profile.businessName} logoUrl={profile.logoUrl} locale={locale} className="btn" label={copy.feed.message} />
                </>
              )}
              <ContactButton profileId={profile.id} member={member} details={contactDetails} website={websiteRow} owner={owner} locale={locale} copy={contactCopy} label={pcopy.header.contact} />
              <CopyLinkButton path={here} label={copy.profile.copyLink} copiedLabel={copy.profile.linkCopied} className="btn profile-copy-btn" icon="link" />
              {/* Share is a bordered button and there is no Save icon in the header (Daniel's v3 design, 12 Dec 2026); profiles are still saved from Explore. */}
              <ShareMenu url={absoluteShareUrl(here)} title={`${profile.businessName} | RepGet Network`} text={profile.description ?? ""} kind="profile" name={profile.businessName} handle={profile.handle} locale={locale} className="btn profile-share-btn" />
              <PassportButton
                facts={{ name: profile.businessName, category: profile.category || type, handle: profile.handle, host: website ? displayHost(website) : null, words: { label: d17.passport.label, identity: d17.passport.identity, foot: d17.passport.foot } }}
                logoUrl={profile.logoUrl}
                label={d17.passport.button}
                copy={{ title: d17.passport.title, done: d17.passport.done, failed: d17.passport.failed }}
                className="btn"
              />
            </div>
          </div>
          <div className="n17-passport-label">
            <ShieldCheck size={14} /> <span>{d17.passport.label}</span>
          </div>
          <h1>
            {profile.businessName} <RankButton name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} total={mine.rp} locale={locale} copy={rankCopy} outline />{" "}
            {/* Paid only: the free 7-day reward keeps its benefits without the mark (16 Dec 2026). */}
            {owner && pro.business ? <span className="chip purple">{pcopy.header.pro}</span> : null}
            {mine.verified ? (
              <span className="verified" title={engageCopy.verify.chipTitle}>
                <Icon name="badge" />
              </span>
            ) : null}
          </h1>
          <div className="profile-sub">
            <span>@{profile.handle}</span>
            <span>·</span>
            <span>{profile.category || type}</span>
            <span>·</span>
            <span className="row" style={{ gap: 3 }}>
              <Icon name="pin" className="sm" />
              {countryLabel(profile.country, pcopy.fallback.country)}
            </span>
          </div>
          <p className="profile-bio">{profile.description || pcopy.fallback.bio}</p>
          <div className="rp-profile-level">
            <RankTag total={mine.rp} copy={engageCopy} outline />
            {mine.verified ? (
              <span className="chip green" title={engageCopy.verify.chipTitle}>
                <Icon name="shield" className="sm" /> {engageCopy.verify.chip}
              </span>
            ) : null}
          </div>
          <div className="profile-statline profile-social-stats">
            <ConnectionsButton
              member={{ id: profile.id, ...member }}
              kind="followers"
              counts={{ followers: profile.followers, following: profile.following }}
              variant="stat"
              locale={locale}
              copy={connectionsCopy}
              rankCopy={rankCopy}
              signInHref={signIn}
            />
            <ConnectionsButton
              member={{ id: profile.id, ...member }}
              kind="following"
              counts={{ followers: profile.followers, following: profile.following }}
              variant="stat"
              locale={locale}
              copy={connectionsCopy}
              rankCopy={rankCopy}
              signInHref={signIn}
            />
            <Link className="profile-stat-button" href={tabHref(here, "posts")}>
              <b>{formatNumber(profile.posts, locale)}</b> {profile.posts === 1 ? pcopy.header.postOne : copy.profile.posts}
            </Link>
            <span>
              <Icon name="calendar" className="sm" /> {format(copy.profile.joined, { date: formatDate(profile.createdAt, locale, { month: "short", year: "numeric" }) })}
            </span>
            {website ? <WebsiteLink href={website} label={copy.explore.visitWebsite} className="btn primary sm" rel={rel} profileId={profile.id} spotlight={spotlight} copy={spotlightCopy} /> : null}
          </div>
          <div className="profile-metrics-line member-engagement">
            <UpvoteProfileButton
              profileId={profile.id}
              initialOn={marks.upvotedProfiles.has(profile.id)}
              initialCount={profile.upvotes}
              word={pcopy.header.upvotes}
              wordOne={pcopy.header.upvote}
              ariaLabel={format(pcopy.header.upvoteAria, { name: profile.businessName })}
              ariaLabelOn={format(pcopy.header.removeUpvoteAria, { name: profile.businessName })}
              ownTitle={pcopy.header.ownUpvote}
              toasts={{ on: pcopy.header.upvoted, off: pcopy.header.upvoteRemoved }}
              signInHref={signIn}
              disabled={owner}
            />
            <span className="profile-view-count" title={pcopy.header.viewsTitle}>
              <Icon name="eye" className="sm" />
              <b>{formatNumber(totals.views, locale)}</b>
              <span>{pcopy.header.views}</span>
            </span>
            <Link className="profile-feedback-link" href={tabHref(here, "feedback", "#profileFeedbackPanel")} title={pcopy.header.commentsTitle}>
              <Icon name="message" className="sm" />
              <b>{formatNumber(liveFeedback, locale)}</b>
              <span>{liveFeedback === 1 ? pcopy.header.comment : pcopy.header.comments}</span>
            </Link>
          </div>
        </div>
        <div className="tabs">
          {tabs.map((item) => (
            <Link key={item} className={item === tab ? "active" : ""} href={tabHref(here, item)} scroll={false} aria-current={item === tab ? "page" : undefined}>
              {tabLabels[item]}
              {item === "feedback" && liveFeedback ? (
                <>
                  {" "}
                  <span className="profile-tab-count">{formatNumber(liveFeedback, locale)}</span>
                </>
              ) : null}
            </Link>
          ))}
        </div>
      </div>
      {owner && tab === "overview" && completion ? <CompletionPanel completion={completion} rewardEarned={rewardEarned} editHref={editHref} copy={pcopy.completion} /> : null}
      <div className="profile-grid member-profile-grid">
        <section className="stack">
          {tab === "overview" ? (
            <>
              <ProfileFocus
                locale={locale}
                profile={{ id: profile.id, name: profile.businessName }}
                owner={owner}
                servicesHref={showServices ? tabHref(here, "services") : `${here}#profile-about`}
                achievementsHref={tabHref(here, "achievements")}
                connection={connections.get(profile.id) ?? NOT_CONNECTED}
                signInHref={signIn}
              />
              <div className="panel pad" id="profile-about">
                <div className="section-head">
                  <h3>{format(copy.profile.about, { name: profile.businessName })}</h3>
                  {owner ? (
                    <a className="textlink" href={editHref}>
                      <Icon name="edit" className="sm" /> {pcopy.about.edit}
                    </a>
                  ) : null}
                </div>
                {(profile.about || profile.description || pcopy.fallback.about)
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
                      {websiteRow}
                    </div>
                  </>
                ) : null}
                {/* 12 Dec 2026: the page's name is the link, its short path beside it; a page on the profile's own website follows the website's dofollow state. */}
                {media.links.map((link) => (
                  <div className="row between flexwrap rgn-profile-page-link" key={`${link.label}-${link.url}`} style={{ marginTop: 8 }}>
                    <a className="textlink" href={link.url} target="_blank" rel={onWebsite(link.url, website) ? (rel ?? "noopener") : otherRel(UGC_REL)}>
                      {link.label || displayHost(link.url)} <Icon name="external" className="sm" />
                    </a>
                    <span className="muted small">{shortLinkPath(link.url, website)}</span>
                  </div>
                ))}
                {story ? (
                  <>
                    <div className="divider" />
                    <Link className="textlink" href={story.storyHref}>
                      {copy.profile.caseStudy} <Icon name="arrow" className="sm" />
                    </Link>
                  </>
                ) : null}
              </div>
              <ProfileExtras profileId={profile.id} businessName={profile.businessName} locale={locale} owner={owner} dofollow={linkFollowed(dofollow, profile.websiteUrl, profile.team, forced)} forced={forced} />
              {showServices ? showcasePanel(true) : null}
              <ContactCard profileId={profile.id} member={member} details={contactDetails} website={websiteRow} owner={owner} locale={locale} copy={contactCopy} />
              {feedbackPanel(true)}
              <div className="section-head" id="profile-posts" style={{ margin: "5px 0 0" }}>
                <h3>{copy.profile.recent}</h3>
                <Link className="textlink" href={tabHref(here, "posts")}>
                  {pcopy.activity.allPosts}
                </Link>
              </div>
              {posts.length ? (
                posts.slice(0, 2).map(postCard)
              ) : (
                <div className="panel empty">
                  <Icon name="message" />
                  <h3>{pcopy.activity.noPostsTitle}</h3>
                  <p>{owner ? DEC15_NETWORK_COPY[locale].profile.ownerNoPosts : pcopy.activity.noPostsFollow}</p>
                  {owner ? (
                    <Link className="btn primary" href={feedPath(locale, { compose: 1 })}>
                      {pcopy.activity.createPost}
                    </Link>
                  ) : (
                    followButton
                  )}
                </div>
              )}
            </>
          ) : tab === "posts" ? (
            <>
              {owner ? (
                <Composer
                  locale={locale}
                  author={{ id: profile.id, ...member }}
                  visitor={false}
                  join={{ signUp: SIGN_UP_HREF, signIn: signInHref(here) }}
                  hidden={profile.visibility !== "visible" ? { text: FEED_COPY[locale].composer.errors.hidden, action: copy.edit.show, href: `${EDIT_PROFILE_PATH}?id=${profile.id}` } : null}
                />
              ) : null}
              {posts.length ? (
                posts.map((post, index) => (
                  <Fragment key={post.id}>
                    {postCard(post)}
                    {/* The feed's AdSense unit at the feed's places (18 Dec 2026); none on one's own profiles. */}
                    {ad && feedSlots(index, posts.length, false, AD_EVERY, false, AD_FIRST).ad ? <div className="rgn-ad">{ad}</div> : null}
                  </Fragment>
                ))
              ) : (
                <div className="panel empty">
                  <Icon name="message" />
                  <h3>{pcopy.activity.noPostsTitle}</h3>
                  <p>{pcopy.activity.noPostsTab}</p>
                </div>
              )}
            </>
          ) : tab === "services" ? (
            showcasePanel(false)
          ) : tab === "achievements" ? (
            <div className="panel pad rp-profile-achievements" id="profile-achievements">
              <AchievementGrid
                head={<h3>{owner ? pcopy.achievements.yours : pcopy.achievements.earned}</h3>}
                owner={member}
                items={achievements}
                copy={{ ...engageCopy.achievements, openCollection: pcopy.achievements.unlocked, none: pcopy.achievements.none, close: engageCopy.common.close }}
                locale={locale}
                onlyEarned={!owner}
                showOpener
              />
              {owner ? (
                <>
                  <div className="divider" />
                  <Link className="btn soft" href={ENGAGE_PATHS.reputation}>
                    <EngageIcon name="award" /> {pcopy.achievements.dashboard}
                  </Link>
                </>
              ) : null}
            </div>
          ) : tab === "feedback" ? (
            feedbackPanel(false)
          ) : (
            <InsightsPanel
              values={{ views: totals.views, clicks: totals.clicks, followers: profile.followers, upvotes: profile.upvotes }}
              analyticsHref={`${ANALYTICS_PATH}?id=${profile.id}`}
              locale={locale}
              copy={pcopy.insights}
            />
          )}
        </section>
        <aside className="rightcol">
          {/* The owner's own card is the rail's "Your reputation" already (network-frame.tsx RpSummaryCard): not twice (15 Dec 2026). */}
          {railHasReputation ? null : <ProfileRpSummary member={member} total={mine.rp} achievements={achievements} owner={owner} locale={locale} copy={pcopy.rp} engage={engageCopy} rankCopy={rankCopy} />}
          <SocialCard profileId={profile.id} socials={media.socials} owner={owner} rel={otherRel(SOCIAL_REL)} copy={{ ...pcopy.socials, close: pcopy.common.close, cancel: pcopy.common.cancel, generic: pcopy.common.generic }} />
        </aside>
      </div>
    </NetworkShell>
  );
}
