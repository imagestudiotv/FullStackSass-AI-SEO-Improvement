"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { COMMENT_MAX, RP_LEVELS } from "@/lib/club/engage-config";
import { addCommentAction, deleteCommentAction, reportCommentAction, upvoteCommentAction } from "@/lib/club/engage-actions";
import { format } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";

import { Avatar } from "./avatar";
import { EngageIcon } from "./engage-icon";
import { RankEmblem } from "./rank";

/**
 * A post's footer and its discussion (design postCard footer, commentsHTML,
 * commentBranch): upvote, comments, save and share; the thread opens under
 * the post with one level of replies, "helpful" upvotes (never one's own),
 * reply, report and delete. Comments are rendered by the server
 * (lib/club/comments.ts); after a change the page refreshes.
 */

export type CommentItem = {
  id: string;
  parentId: string | null;
  body: string;
  when: string;
  upvotes: number;
  upvoted: boolean;
  own: boolean;
  /** The author's reputation level index (0-4), for the emblem. */
  level: number;
  author: { handle: string; businessName: string; logoUrl: string | null; href: string };
};

export type CommentsCopy = EngageCopy["comments"] & { generic: string; signin: string };

function go(href: string) {
  window.location.assign(href);
}

function CommentForm({ postId, parentId, placeholder, submit, cancel, onDone, copy }: { postId: string; parentId: string | null; placeholder: string; submit: string; cancel?: () => void; onDone: () => void; copy: CommentsCopy }) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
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

function Comment({ item, replies, postId, depth, signIn, copy, refresh }: { item: CommentItem; replies: CommentItem[]; postId: string; depth: number; signIn: string | null; copy: CommentsCopy; refresh: () => void }) {
  const [vote, setVote] = useState({ on: item.upvoted, count: item.upvotes });
  const [replying, setReplying] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const level = RP_LEVELS[Math.max(0, Math.min(RP_LEVELS.length - 1, item.level))];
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
                <span className="post-rank" aria-hidden="true">
                  <RankEmblem level={level} />
                </span>
              </div>
              <time>{item.when}</time>
            </div>
            <p style={{ whiteSpace: "pre-line" }}>{item.body}</p>
          </div>
          <div className="comment-actions">
            <button
              type="button"
              className={`comment-vote ${vote.on ? "active" : ""}`.trim()}
              aria-pressed={vote.on}
              disabled={pending || item.own}
              title={item.own ? copy.errors.own : copy.helpful}
              onClick={() => {
                if (signIn) return go(signIn);
                start(async () => {
                  const result = await upvoteCommentAction(item.id);
                  if (result.ok) setVote({ on: result.on, count: result.count });
                  else setNote(copy.errors[result.error as keyof CommentsCopy["errors"]] ?? copy.generic);
                });
              }}
            >
              <EngageIcon name="up" className="sm" /> {vote.count} <span>{copy.helpful}</span>
            </button>
            <button type="button" onClick={() => (signIn ? go(signIn) : setReplying(true))}>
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
                  if (signIn) return go(signIn);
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
            />
          ) : null}
        </div>
      </div>
      {replies.map((reply) => (
        <div className={`thread-children ${depth >= 1 ? "flat-child" : ""}`.trim()} key={reply.id}>
          <Comment item={reply} replies={[]} postId={postId} depth={depth + 1} signIn={signIn} copy={copy} refresh={refresh} />
        </div>
      ))}
    </div>
  );
}

/** The post's footer (upvote, comment, save, share) and, when opened, its discussion. */
export function PostEngage({
  postId,
  comments,
  upvote,
  save,
  share,
  signIn,
  copy,
  initiallyOpen = false,
}: {
  postId: string;
  comments: CommentItem[];
  upvote: ReactNode;
  save: ReactNode;
  share: ReactNode;
  signIn: string | null;
  copy: CommentsCopy;
  initiallyOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(initiallyOpen);
  const roots = comments.filter((comment) => !comment.parentId || !comments.some((other) => other.id === comment.parentId));
  const refresh = () => router.refresh();
  return (
    <>
      <div className="post-footer">
        {upvote}
        <button type="button" className={`post-action ${open ? "active" : ""}`.trim()} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <EngageIcon name="message" /> {comments.length} <span className="label-hide">{copy.comment}</span>
        </button>
        {save}
        <span className="grow" />
        {share}
      </div>
      {open ? (
        <section className="thread-comments">
          <div className="row between thread-heading">
            <h3>{format(copy.discussion, { count: comments.length })}</h3>
          </div>
          {roots.map((comment) => (
            <Comment
              key={comment.id}
              item={comment}
              replies={comments.filter((reply) => reply.parentId === comment.id)}
              postId={postId}
              depth={0}
              signIn={signIn}
              copy={copy}
              refresh={refresh}
            />
          ))}
          {signIn ? (
            <a className="btn primary sm" href={signIn}>
              {copy.send}
            </a>
          ) : (
            <CommentForm postId={postId} parentId={null} placeholder={copy.placeholder} submit={copy.send} onDone={refresh} copy={copy} />
          )}
        </section>
      ) : null}
    </>
  );
}
