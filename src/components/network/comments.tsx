"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { COMMENT_MAX } from "@/lib/club/engage-config";
import { addCommentAction, deleteCommentAction, reportCommentAction, upvoteCommentAction } from "@/lib/club/engage-actions";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { Avatar } from "./avatar";
import { EngageIcon } from "./engage-icon";
import { LinkedText } from "./post-text";
import { RankButton, type RankCopy } from "./rank-button";
import { askToJoin } from "./shell-events";

/**
 * A post's footer and its discussion (design postCard footer, commentsHTML,
 * commentBranch). The footer: Upvote, Comments, Views, then Visit, Share
 * and the bookmark. Comments lead to the post's discussion page
 * (/post/<id>), where the thread shows under the post: replies nest to any
 * depth (flattened from the third level, design flat-child), #hashtags are
 * links, each author's rank opens the levels, comments are upvoted by
 * other members (never one's own), replied to, reported or deleted.
 * Comments are rendered by the server (lib/club/comments.ts); after a
 * change the page refreshes.
 */

export type CommentItem = {
  id: string;
  parentId: string | null;
  body: string;
  when: string;
  upvotes: number;
  upvoted: boolean;
  own: boolean;
  /** The author's reputation level index (0-4). */
  level: number;
  /** The author's reputation total, for the rank button. */
  rp?: number;
  author: { handle: string; businessName: string; logoUrl: string | null; href: string };
};

export type CommentsCopy = EngageCopy["comments"] & { generic: string; signin: string };

function go(href: string) {
  window.location.assign(href);
}

type ThreadContext = { postId: string; all: CommentItem[]; signIn: string | null; copy: CommentsCopy; refresh: () => void; locale: Locale; rank: RankCopy };

function CommentForm({ postId, parentId, placeholder, submit, cancel, onDone, copy, locale }: { postId: string; parentId: string | null; placeholder: string; submit: string; cancel?: () => void; onDone: () => void; copy: CommentsCopy; locale: Locale }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      id={parentId ? undefined : "commentForm"}
      className={`stack ${parentId ? "comment-reply-form" : "root-comment-form"}`}
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        start(async () => {
          const result = await addCommentAction({ postId, body, parentId });
          if (!result.ok) {
            if (result.error === "signin") return go("/sign-in");
            setError(copy.errors[result.error as keyof CommentsCopy["errors"]] ?? copy.generic);
            return;
          }
          setBody("");
          toast.success(parentId ? FEED_COPY[locale].comments.replyPublished : FEED_COPY[locale].comments.commentPublished);
          onDone();
        });
      }}
    >
      <textarea name="text" required maxLength={COMMENT_MAX} placeholder={placeholder} aria-label={placeholder} value={body} onChange={(event) => setBody(event.target.value)} autoFocus={Boolean(parentId)} />
      {error ? (
        <p className="rgn-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row" style={{ justifyContent: "flex-end" }}>
        {cancel ? (
          <button type="button" className="btn ghost sm" onClick={cancel}>
            {copy.cancel}
          </button>
        ) : null}
        <button type="submit" className="btn primary sm" disabled={pending || body.trim().length === 0}>
          <EngageIcon name="send" className="sm" /> {submit}
        </button>
      </div>
    </form>
  );
}

function Comment({ item, depth, context }: { item: CommentItem; depth: number; context: ThreadContext }) {
  const { postId, all, signIn, copy, refresh, locale, rank } = context;
  const [vote, setVote] = useState({ on: item.upvoted, count: item.upvotes });
  const [replying, setReplying] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const upvoteWord = FEED_COPY[locale].comments.upvote;
  const replies = all.filter((reply) => reply.parentId === item.id);
  return (
    <div className={`comment-thread ${depth ? "comment-reply" : ""}`.trim()} id={`comment-${item.id}`}>
      <div className="comment-item">
        <Link className="comment-author-avatar" href={item.author.href} aria-label={item.author.businessName}>
          <Avatar name={item.author.businessName} handle={item.author.handle} logoUrl={item.author.logoUrl} size="small" round />
        </Link>
        <div className="comment-content">
          <div className="comment-bubble">
            <div className="row between comment-title">
              <div className="row" style={{ gap: 5 }}>
                <Link className="comment-author-name" href={item.author.href}>
                  {item.author.businessName}
                </Link>
                <RankButton name={item.author.businessName} handle={item.author.handle} logoUrl={item.author.logoUrl} total={item.rp ?? 0} locale={locale} copy={rank} />
              </div>
              <time>{item.when}</time>
            </div>
            <p style={{ whiteSpace: "pre-line" }}>
              <LinkedText text={item.body} locale={locale} />
            </p>
          </div>
          <div className="comment-actions">
            <button
              type="button"
              className={`comment-vote ${vote.on ? "active" : ""}`.trim()}
              aria-pressed={vote.on}
              disabled={pending || item.own}
              title={item.own ? copy.errors.own : upvoteWord}
              onClick={() => {
                if (signIn) return askToJoin(signIn);
                start(async () => {
                  const result = await upvoteCommentAction(item.id);
                  if (result.ok) setVote({ on: result.on, count: result.count });
                  else setNote(copy.errors[result.error as keyof CommentsCopy["errors"]] ?? copy.generic);
                });
              }}
            >
              <EngageIcon name="up" className="sm" /> {vote.count} <span>{upvoteWord}</span>
            </button>
            <button type="button" onClick={() => (signIn ? askToJoin(signIn) : setReplying(true))}>
              <EngageIcon name="message" className="sm" /> {copy.reply}
            </button>
            {item.own ? (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const result = await deleteCommentAction(item.id);
                    if (result.ok) refresh();
                  })
                }
              >
                <EngageIcon name="close" className="sm" /> {copy.remove}
              </button>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (signIn) return askToJoin(signIn);
                  start(async () => {
                    const result = await reportCommentAction(item.id);
                    setNote(result.ok ? (result.state === "already" ? copy.alreadyReported : copy.reported) : copy.alreadyReported);
                  });
                }}
              >
                <EngageIcon name="flag" className="sm" /> {copy.report}
              </button>
            )}
            {note ? (
              <span className="muted small" role="status">
                {note}
              </span>
            ) : null}
          </div>
          {replying ? (
            <CommentForm
              postId={postId}
              parentId={item.id}
              placeholder={format(copy.replyTo, { name: item.author.businessName })}
              submit={copy.reply}
              cancel={() => setReplying(false)}
              onDone={() => {
                setReplying(false);
                refresh();
              }}
              copy={copy}
              locale={locale}
            />
          ) : null}
        </div>
      </div>
      {replies.map((reply) => (
        <div className={`thread-children ${depth >= 2 ? "flat-child" : ""}`.trim()} key={reply.id}>
          <Comment item={reply} depth={depth + 1} context={context} />
        </div>
      ))}
    </div>
  );
}

/** The post's footer and, on its discussion page, the discussion. */
export function PostEngage({
  postId,
  comments,
  upvote,
  save,
  share,
  visit,
  views,
  signIn,
  copy,
  locale,
  rank,
  discussionHref,
  full = false,
}: {
  postId: string;
  comments: CommentItem[];
  upvote: ReactNode;
  save: ReactNode;
  share: ReactNode;
  /** The footer's Visit (posts with a link). */
  visit?: ReactNode;
  /** Impressions (lib/club/post-stats.ts). */
  views: number;
  signIn: string | null;
  copy: CommentsCopy;
  locale: Locale;
  rank: RankCopy;
  /** The post's discussion page, scrolled to the comment form. */
  discussionHref: string;
  /** The discussion page: the thread shows. */
  full?: boolean;
}) {
  const router = useRouter();
  const feed = FEED_COPY[locale].card;
  const roots = comments.filter((comment) => !comment.parentId || !comments.some((other) => other.id === comment.parentId));
  const context: ThreadContext = { postId, all: comments, signIn, copy, refresh: () => router.refresh(), locale, rank };
  const count = (
    <>
      <EngageIcon name="message" /> {comments.length} <span className="label-hide">{feed.comments}</span>
    </>
  );
  return (
    <>
      <div className="post-footer">
        {upvote}
        {full ? (
          <button
            type="button"
            className="post-action"
            onClick={() => {
              const form = document.getElementById("commentForm");
              form?.scrollIntoView({ block: "center", behavior: "smooth" });
              form?.querySelector("textarea")?.focus({ preventScroll: true });
            }}
          >
            {count}
          </button>
        ) : (
          <Link className="post-action" href={discussionHref}>
            {count}
          </Link>
        )}
        <span className="post-action" title={feed.views} aria-label={`${feed.views}: ${formatNumber(views, locale)}`}>
          <EngageIcon name="eye" /> {formatNumber(views, locale)}
        </span>
        <span className="grow" />
        {visit}
        {share}
        {save}
      </div>
      {full ? (
        <section className="thread-comments" id="commentsSection">
          <div className="row between thread-heading">
            <h3>{format(copy.discussion, { count: comments.length })}</h3>
          </div>
          {roots.map((comment) => (
            <Comment key={comment.id} item={comment} depth={0} context={context} />
          ))}
          {signIn ? (
            <button type="button" className="btn primary sm" onClick={() => askToJoin(signIn)}>
              {copy.send}
            </button>
          ) : (
            <CommentForm postId={postId} parentId={null} placeholder={copy.placeholder} submit={copy.send} onDone={context.refresh} copy={copy} locale={locale} />
          )}
        </section>
      ) : null}
    </>
  );
}
