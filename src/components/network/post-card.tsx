import Link from "next/link";
import type { ReactNode } from "react";

import type { FeedPost } from "@/lib/club/feed";
import { displayHost } from "@/lib/club/handles";
import { feedPath, messagesPath, profilePath, UGC_REL } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import type { NetworkCopy } from "@/lib/i18n/network";
import { format } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { CopyLinkButton, FollowButton, PostMenu, PostUpvoteButton } from "./buttons";
import { PostEngage } from "./comments";
import { SaveButton } from "./engage-buttons";
import { Icon } from "./icon";
import { PollCard } from "./poll";
import type { PostEngageProps } from "./post-engage";
import { PostText } from "./post-text";
import { RankButton } from "./rank-button";

/**
 * One post (the design's article.panel.post): the author's line with Follow,
 * Message and the "..." menu (report, or delete one's own), the text with
 * its hashtags, the link card, and the footer's upvote and share.
 */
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
  /** A label beside the author (the paid side's "Sponsored" chip, components/network/pay/sponsored.tsx). */
  badge?: ReactNode;
  /** Network wave 2: comments, poll, reputation emblem, save (post-engage.ts); without it the base card. */
  engage?: PostEngageProps | null;
}) {
  const authorHref = profilePath(locale, post.author.handle);
  return (
    <article className="panel post" id={`post-${post.id}`}>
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
            </div>
          </div>
          {badge}
          {own ? null : (
            <>
              <FollowButton profileId={post.author.id} initialOn={following} labels={{ follow: copy.follow, following: copy.following }} signInHref={signIn} />
              <Link className="post-message" href={signIn ?? messagesPath(post.author.handle)} title={format(copy.messageTo, { name: post.author.businessName })}>
                <Icon name="message" />
                <span>{copy.message}</span>
              </Link>
            </>
          )}
          <PostMenu
            postId={post.id}
            own={own}
            signInHref={signIn}
            labels={{ options: copy.options, report: copy.report, reported: copy.reported, alreadyReported: copy.alreadyReported, remove: copy.remove, removed: copy.removed }}
          />
        </div>
        <PostText text={post.body} seeMore={copy.seeMore} topicBase={feedPath(locale)} />
        {engage?.poll ? <PollCard postId={post.id} initial={engage.poll} signIn={signIn} locale={locale} copy={engage.copy.polls} /> : null}
        {post.linkUrl ? (
          <div className="linkpreview">
            <Icon name="link" className="lg" />
            <div className="grow">
              <div className="strong small">{displayHost(post.linkUrl)}</div>
              <div className="muted small wrap">{post.linkUrl}</div>
            </div>
            <a href={post.linkUrl} target="_blank" rel={`${UGC_REL} noreferrer`} className="btn sm">
              {copy.visit} <Icon name="external" className="sm" />
            </a>
          </div>
        ) : null}
      </div>
      {engage ? (
        <PostEngage
          postId={post.id}
          comments={engage.comments}
          upvote={<PostUpvoteButton postId={post.id} initialOn={upvoted} initialCount={post.upvotes} word={copy.upvote} signInHref={signIn} />}
          save={<SaveButton targetType="post" targetId={post.id} initialOn={engage.saved} labels={engage.copy.save} signInHref={signIn} />}
          share={<CopyLinkButton path={`${authorHref}#post-${post.id}`} label={copy.share} copiedLabel={copy.copied} />}
          signIn={signIn}
          copy={engage.copy.comments}
          initiallyOpen={engage.open}
        />
      ) : (
        <div className="post-footer">
          <PostUpvoteButton postId={post.id} initialOn={upvoted} initialCount={post.upvotes} word={copy.upvote} signInHref={signIn} />
          <span className="grow" />
          <CopyLinkButton path={`${authorHref}#post-${post.id}`} label={copy.share} copiedLabel={copy.copied} />
        </div>
      )}
    </article>
  );
}
