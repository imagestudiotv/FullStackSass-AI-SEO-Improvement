import Link from "next/link";
import type { ReactNode } from "react";

import type { FeedPost } from "@/lib/club/feed";
import { editStart } from "@/lib/club/compose-fields";
import { NOT_CONNECTED } from "@/lib/club/connection-rules";
import { displayHost } from "@/lib/club/handles";
import { profilePath } from "@/lib/club/links";
import { readGrowthDetails, readIntroDetails } from "@/lib/club/post-kinds";
import { backgroundCss, postPath, postTopics, previewCut, SHARE_ORIGIN, topicPath } from "@/lib/club/post-rules";
import { firstPicture, videoStill } from "@/lib/club/post-video";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { format } from "@/lib/i18n/format";
import { NETWORK_PAY_COPY, type NetworkCopy } from "@/lib/i18n/network";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { FollowButton, PostUpvoteButton } from "./buttons";
import { PostEngage } from "./comments";
import { ComposerIcon } from "./composer-icon";
import { ConnectButton } from "./connect-button";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { OpportunityStatusButton, RespondButton } from "./opportunity-respond";
import { PollCard } from "./poll";
import { GrowthFeature, IntroFeature, LaunchFeature, OpportunityFeature } from "./post-feature";
import { PostGallery } from "./post-gallery";
import type { PostEngageProps } from "./post-engage";
import { PostFrame, PostMenu, PostSaveButton, type PostEditData } from "./post-menu";
import { LinkedText, PostText } from "./post-text";
import { RankButton } from "./rank-button";
import { ShareMenu } from "./share-menu";

/**
 * One post (design postCard): the author's line with "You", "Sponsored" or
 * Follow, Message and the "..." menu; the text with "See more" (whole on the
 * discussion page), the poll, the topic chips, the photo / video /
 * background card and the link card; the footer's Upvote, Comments, Views,
 * Visit, Share and Save. A sponsored post's links are rel "sponsored". An
 * introduction, an opportunity, a launch and a growth story (16 Dec 2026)
 * show their own card instead of the text and the link card
 * (post-feature.tsx).
 */

/** The design's extLink rel: nofollow always, "sponsored" on a paid placement, else "ugc". */
export function postLinkRel(sponsored: boolean): string {
  return `noopener noreferrer nofollow ${sponsored ? "sponsored" : "ugc"}`;
}

/**
 * The topic chips under the text: the hashtags the reader does not already see as links in it -
 * all of them beside a background card (its text links only web addresses), those after "See more" on a cut
 * card, none when the whole text shows (15 Dec 2026: a post ending in a hashtag line showed the
 * same line twice).
 */
export function chipTopics(body: string, { background, full }: { background: boolean; full: boolean }): string[] {
  const topics = postTopics(body);
  if (background || !body || topics.length === 0) return topics;
  const cut = full ? null : previewCut(body);
  if (cut === null) return [];
  const shown = new Set(postTopics(body.slice(0, cut)).map((topic) => topic.toLocaleLowerCase()));
  return topics.filter((topic) => !shown.has(topic.toLocaleLowerCase()));
}

export function PostCard({
  post,
  locale,
  copy,
  when,
  upvoted,
  following,
  own,
  manage = own,
  signIn,
  badge,
  sponsored = false,
  engage,
}: {
  post: FeedPost;
  locale: Locale;
  copy: NetworkCopy["feed"];
  /** "2h ago", computed on the server. */
  when: string;
  upvoted: boolean;
  following: boolean;
  /** The viewer acts as the author ("You"). */
  own: boolean;
  /** The author is any of the viewer's profiles: they may edit and delete the post. */
  manage?: boolean;
  /** Sign-in address for a visitor; null when signed in. */
  signIn: string | null;
  /** The paid side's label ("Sponsored" chip, components/network/pay/sponsored.tsx); it takes Follow's place. */
  badge?: ReactNode;
  /** A paid placement (the feed's sponsored slot): its links are rel "sponsored". */
  sponsored?: boolean;
  /** Network wave 2: comments, poll, reputation emblem, save, views (post-engage.ts); without it the base card. */
  engage?: PostEngageProps | null;
}) {
  const feed = FEED_COPY[locale];
  const authorHref = profilePath(locale, post.author.handle);
  const paid = sponsored || Boolean(badge);
  const rel = postLinkRel(paid);
  const background = backgroundCss(post.background);
  const full = engage?.open ?? false;
  const topics = chipTopics(post.body, { background: Boolean(background), full });
  const images = post.images?.length ? post.images : post.imageUrl ? [{ url: post.imageUrl, thumbUrl: null, width: null, height: null, alt: null }] : [];
  const still = videoStill(post.videoUrl);
  const discussion = postPath(locale, post.id);
  const shareUrl = `${SHARE_ORIGIN}${discussion}`;
  const edit: PostEditData | null = manage ? { ...editStart(post, images, engage?.poll ? { options: [...engage.poll.options] } : null), votes: engage?.poll?.total ?? 0 } : null;
  const mine = own && !signIn;
  const special = post.kind === "intro" || post.kind === "opportunity" || post.kind === "launch" || post.kind === "growth";
  const topAction = paid
    ? (badge ?? <span className="chip amber">{NETWORK_PAY_COPY[locale].common.sponsored}</span>)
    : mine
      ? <span className="chip neutral">{feed.card.you}</span>
      : (
        <FollowButton
          profileId={post.author.id}
          initialOn={following}
          labels={{ follow: copy.follow, following: copy.following }}
          signInHref={signIn}
          toasts={{ on: format(feed.menu.following, { name: post.author.businessName }), off: format(feed.menu.unfollowed, { name: post.author.businessName }) }}
        />
      );
  const visit = post.linkUrl && !special ? (
    <a href={post.linkUrl} target="_blank" rel={rel} className="post-action">
      {copy.visit} <Icon name="external" className="sm" />
    </a>
  ) : null;
  const share = <ShareMenu url={shareUrl} title={(post.title || post.body).slice(0, 200)} text={post.title ? `${post.title}\n\n${post.body}` : post.body} kind="post" name={post.author.businessName} handle={post.author.handle} locale={locale} />;
  return (
    <PostFrame postId={post.id} id={`${paid ? "sponsored" : "post"}-${post.id}`} className="panel post">
      <div className="post-body">
        <div className="row post-head">
          <Link href={authorHref} aria-label={post.author.businessName}>
            <Avatar name={post.author.businessName} handle={post.author.handle} logoUrl={post.author.logoUrl} />
          </Link>
          <div className="grow">
            <div className="post-author">
              <Link href={authorHref}>{post.author.businessName}</Link>
              {engage ? <RankButton name={post.author.businessName} handle={post.author.handle} logoUrl={post.author.logoUrl} total={engage.rp} locale={locale} copy={engage.copy.rank} /> : null}
            </div>
            <div className="post-meta">
              <span className="post-meta-handle">@{post.author.handle}</span>
              <span>
                {" · "}
                {when}
                {post.editedAt ? <span title={new Date(post.editedAt).toISOString()}> · {feed.card.edited}</span> : null}
              </span>
            </div>
          </div>
          {topAction}
          {mine ? null : <MessageButton handle={post.author.handle} name={post.author.businessName} logoUrl={post.author.logoUrl} locale={locale} />}
          <PostMenu
            postId={post.id}
            own={mine}
            manage={manage && !signIn}
            locale={locale}
            signIn={signIn}
            shareUrl={shareUrl}
            saved={engage?.saved ?? false}
            edit={edit}
            author={{ id: post.author.id, name: post.author.businessName, handle: post.author.handle, logoUrl: post.author.logoUrl }}
          />
        </div>
        {background || !post.body || engage?.poll || (special && post.kind !== "growth") ? null : <PostText text={post.body} locale={locale} full={full} />}
        {special ? <KindCard post={post} locale={locale} full={full} mine={mine} signIn={signIn} connection={engage?.connection ?? null} rel={rel} /> : null}
        {engage?.poll ? <PollCard postId={post.id} question={<LinkedText text={post.body} locale={locale} />} initial={engage.poll} signIn={signIn} locale={locale} copy={engage.copy.polls} /> : null}
        {topics.length > 0 ? (
          <div className="post-tags">
            {topics.map((topic) => (
              <Link key={topic} className="post-hashtag" href={topicPath(locale, topic)}>
                #{topic}
              </Link>
            ))}
          </div>
        ) : null}
        {background ? (
          <div className="post-visual">
            <div className="post-background-card social-bg-post" style={{ background }}>
              <div className="bg-copy">
                <LinkedText text={post.body} locale={locale} hashtags={false} />
              </div>
            </div>
          </div>
        ) : special ? null : images.length ? (
          <PostGallery images={images} copy={DEC12_NETWORK_COPY[locale].gallery} fallbackAlt={feed.card.attachedImage} />
        ) : post.videoUrl ? (
          <div className="post-visual">
            {/* With its still (videos since 16 Dec 2026), nothing of the video is loaded before Play, and its place is kept; an older one shows its first picture (firstPicture: phones draw none by themselves). */}
            <video
              className="feed-video"
              src={still ? post.videoUrl : firstPicture(post.videoUrl)}
              poster={still?.url}
              style={still ? { aspectRatio: `${still.width} / ${still.height}` } : undefined}
              controls
              playsInline
              preload={still ? "none" : "metadata"}
            />
          </div>
        ) : post.videoName ? (
          <div className="post-visual">
            <div className="video-placeholder">
              <span className="video-badge">
                <ComposerIcon name="video" /> {feed.card.videoBadge}
              </span>
              <h4>{post.videoName}</h4>
              <p>{feed.card.videoUnavailable}</p>
            </div>
          </div>
        ) : null}
        {post.linkUrl && !special ? (
          <div className="linkpreview">
            <Icon name="link" className="lg" />
            <div className="grow">
              <div className="strong small">{displayHost(post.linkUrl)}</div>
              <div className="muted small wrap">{post.linkUrl}</div>
            </div>
            <a href={post.linkUrl} target="_blank" rel={rel} className="btn sm">
              {copy.visit} <Icon name="external" className="sm" />
            </a>
          </div>
        ) : null}
      </div>
      {engage ? (
        <PostEngage
          postId={post.id}
          comments={engage.comments}
          upvote={<PostUpvoteButton postId={post.id} initialOn={upvoted} initialCount={post.upvotes} word={feed.card.upvote} signInHref={signIn} />}
          save={<PostSaveButton postId={post.id} initialOn={engage.saved} locale={locale} signIn={signIn} />}
          share={share}
          visit={visit}
          views={engage.views ?? 0}
          signIn={signIn}
          copy={engage.copy.comments}
          locale={locale}
          rank={engage.copy.rank}
          discussionHref={`${discussion}#commentsSection`}
          full={full}
          writers={engage.writers}
        />
      ) : (
        <div className="post-footer">
          <PostUpvoteButton postId={post.id} initialOn={upvoted} initialCount={post.upvotes} word={feed.card.upvote} signInHref={signIn} />
          <span className="grow" />
          {visit}
          {share}
        </div>
      )}
    </PostFrame>
  );
}

/** The card of a post with its own fields: Connect on an introduction, "I'm interested" (or the author's close and reopen) on an opportunity. */
function KindCard({ post, locale, full, mine, signIn, connection, rel }: { post: FeedPost; locale: Locale; full: boolean; mine: boolean; signIn: string | null; connection: PostEngageProps["connection"]; rel: string }) {
  const title = post.title ?? "";
  const text = <PostText text={post.body} locale={locale} full={full} />;
  if (post.kind === "growth") return <GrowthFeature locale={locale} title={title} details={readGrowthDetails(post.details)} link={post.linkUrl} rel={rel} />;
  if (post.kind === "launch") return <LaunchFeature locale={locale} title={title} text={text} link={post.linkUrl} rel={rel} />;
  if (post.kind === "intro") {
    return (
      <IntroFeature
        locale={locale}
        title={title}
        text={text}
        openTo={readIntroDetails(post.details).openTo}
        profileHref={profilePath(locale, post.author.handle)}
        connect={mine ? null : <ConnectButton profileId={post.author.id} name={post.author.businessName} initial={connection ?? NOT_CONNECTED} copy={DEC17_NETWORK_COPY[locale].connect} signInHref={signIn} className="btn" />}
      />
    );
  }
  if (!post.opportunity) return text;
  const closed = post.opportunity.status === "closed";
  const actions = mine ? (
    <OpportunityStatusButton postId={post.id} closed={closed} locale={locale} />
  ) : closed ? (
    <span className="muted small">{DEC17_OPPORTUNITIES_COPY[locale].card.isClosed}</span>
  ) : (
    <RespondButton postId={post.id} author={{ handle: post.author.handle, name: post.author.businessName }} signIn={signIn} locale={locale}>
      <OpportunityOf post={post} locale={locale} text={text} />
    </RespondButton>
  );
  return <OpportunityOf post={post} locale={locale} text={text} actions={actions} />;
}

/** A post's opportunity as its card, in the post and in the dialog that answers it. */
export function OpportunityOf({ post, locale, text, actions }: { post: FeedPost; locale: Locale; text: ReactNode; actions?: ReactNode }) {
  const { opportunity } = post;
  if (!opportunity) return null;
  return (
    <OpportunityFeature
      locale={locale}
      title={post.title ?? ""}
      text={text}
      category={DEC17_OPPORTUNITIES_COPY[locale].categories[opportunity.category]}
      theme={opportunity.theme}
      location={opportunity.location}
      image={post.images?.[0] ?? (post.imageUrl ? { url: post.imageUrl, thumbUrl: null, width: null, height: null, alt: null } : null)}
      closed={opportunity.status === "closed"}
      actions={actions}
    />
  );
}
