import Link from "next/link";
import type { ReactNode } from "react";

import type { FeedPost } from "@/lib/club/feed";
import { displayHost } from "@/lib/club/handles";
import { profilePath } from "@/lib/club/links";
import { backgroundCss, postPath, postTopics, previewCut, SHARE_ORIGIN, topicPath } from "@/lib/club/post-rules";
import { videoStill } from "@/lib/club/post-video";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { format } from "@/lib/i18n/format";
import { NETWORK_PAY_COPY, type NetworkCopy } from "@/lib/i18n/network";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { FollowButton, PostUpvoteButton } from "./buttons";
import { PostEngage } from "./comments";
import { ComposerIcon } from "./composer-icon";
import { Icon } from "./icon";
import { MessageButton } from "./message-modal";
import { PollCard } from "./poll";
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
 * Visit, Share and Save. A sponsored post's links are rel "sponsored".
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
  /** The viewer may act as the author. */
  own: boolean;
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
  const edit: PostEditData | null = own
    ? {
        mode: engage?.poll ? "poll" : background ? "background" : "normal",
        text: post.body,
        background: post.background ?? "",
        imageUrl: post.imageUrl ?? null,
        images: post.images ?? [],
        videoUrl: post.videoUrl ?? null,
        videoName: post.videoName ?? null,
        pollOptions: engage?.poll ? [...engage.poll.options] : ["", ""],
        votes: engage?.poll?.total ?? 0,
      }
    : null;
  const topAction = paid
    ? (badge ?? <span className="chip amber">{NETWORK_PAY_COPY[locale].common.sponsored}</span>)
    : own && !signIn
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
  const visit = post.linkUrl ? (
    <a href={post.linkUrl} target="_blank" rel={rel} className="post-action">
      {copy.visit} <Icon name="external" className="sm" />
    </a>
  ) : null;
  const share = <ShareMenu url={shareUrl} title={post.body.slice(0, 200)} text={post.body} kind="post" name={post.author.businessName} handle={post.author.handle} locale={locale} />;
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
              @{post.author.handle} · {when}
              {post.editedAt ? <span title={new Date(post.editedAt).toISOString()}> · {feed.card.edited}</span> : null}
            </div>
          </div>
          {topAction}
          {own && !signIn ? null : <MessageButton handle={post.author.handle} name={post.author.businessName} logoUrl={post.author.logoUrl} locale={locale} />}
          <PostMenu
            postId={post.id}
            own={own && !signIn}
            locale={locale}
            signIn={signIn}
            shareUrl={shareUrl}
            saved={engage?.saved ?? false}
            edit={edit}
            author={{ id: post.author.id, name: post.author.businessName, handle: post.author.handle, logoUrl: post.author.logoUrl }}
          />
        </div>
        {background || !post.body ? null : <PostText text={post.body} locale={locale} full={full} />}
        {engage?.poll ? <PollCard postId={post.id} initial={engage.poll} signIn={signIn} locale={locale} copy={engage.copy.polls} /> : null}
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
        ) : images.length ? (
          <PostGallery images={images} copy={DEC12_NETWORK_COPY[locale].gallery} fallbackAlt={feed.card.attachedImage} />
        ) : post.videoUrl ? (
          <div className="post-visual">
            {/* With its still (videos since 16 Dec 2026), nothing of the video is loaded before Play, and its place is kept; an older one loads its first picture. */}
            <video
              className="feed-video"
              src={post.videoUrl}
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
        {post.linkUrl ? (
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
