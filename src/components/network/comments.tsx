"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { announcePoints } from "@/components/points/announce";
import { COMMENT_MAX } from "@/lib/club/engage-config";
import { withoutDeleted } from "@/lib/club/engage-rules";
import { encodeMentions, type MentionRef } from "@/lib/club/mention-rules";
import { addCommentAction, deleteCommentAction, reportCommentAction, upvoteCommentAction } from "@/lib/club/engage-actions";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC15_E_COPY } from "@/lib/i18n/dec15-e";
import { DEC18_NETWORK_COPY } from "@/lib/i18n/dec18-network";
import { format, formatNumber } from "@/lib/i18n/format";
import type { EngageCopy } from "@/lib/i18n/network-engage";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import type { NetworkDec8Copy } from "@/lib/i18n/network-dec8";
import { postThreadAction } from "@/lib/club/thread-actions";

import { Avatar } from "./avatar";
import { EngageIcon } from "./engage-icon";
import { MentionBox } from "./mention-box";
import { LinkedText } from "./post-text";
import { RankButton, type RankCopy } from "./rank-button";
import { askToJoin } from "./shell-events";

import "./network-dec18.css";

/**
 * A post's footer and its discussion (design postCard footer, commentsHTML,
 * commentBranch). The footer: Upvote, Comments, Views, then Visit, Share
 * and the bookmark. In the feed, Comments opens the thread in place under
 * the post (Daniel, 2026-12-08: stay on the feed), read again from the
 * server after each change (lib/club/thread-actions.ts); on the post's
 * discussion page (/post/<id>) the thread shows under the post: replies nest to any
 * depth (flattened from the third level, design flat-child), #hashtags are
 * links, each author's rank opens the levels, comments are upvoted by
 * other profiles (never one's own), replied to, reported or deleted. The
 * form says who is writing ("Commenting as", 18 Dec 2026) and lets a member
 * with several profiles choose another for this comment.
 * Comments are rendered by the server (lib/club/comments.ts); after a
 * change the page refreshes. A deleted comment leaves the thread at once,
 * with a toast (15 Dec 2026: it stayed on screen until a reload); on an
 * error it stays and the error shows.
 */

export type CommentItem = {
  id: string;
  parentId: string | null;
  body: string;
  when: string;
  upvotes: number;
  upvoted: boolean;
  /** Written as the profile the viewer acts as. */
  own: boolean;
  /** Written as another of the viewer's profiles: a comment like any other, which they may also delete. */
  manage?: boolean;
  /** The author's reputation level index (0-4). */
  level: number;
  /** The author's reputation total, for the rank button. */
  rp?: number;
  author: { handle: string; businessName: string; logoUrl: string | null; href: string };
};

/** Who the viewer may comment as, the selected profile first in `current` (lib/club/engage-data.ts commentWriters). */
export type CommentWriters = { current: string; profiles: { id: string; name: string; handle: string; logoUrl: string | null }[] };

export type CommentsCopy = EngageCopy["comments"] & { generic: string; signin: string; thread: NetworkDec8Copy["thread"] };

function go(href: string) {
  window.location.assign(href);
}

/**
 * What Delete does with the action's answer (null: it threw): "removed" (the comment leaves the
 * thread, "Comment deleted"), "signin", or "error" (it stays, with the reason).
 */
export function commentDeleteOutcome(
  result: { ok: true } | { ok: false; error: string } | null,
  copy: Pick<CommentsCopy, "errors" | "generic">,
  locale: Locale,
): { kind: "removed"; toast: string } | { kind: "signin" } | { kind: "error"; message: string } {
  if (result?.ok) return { kind: "removed", toast: DEC15_E_COPY[locale].comments.deleted };
  if (result?.error === "signin") return { kind: "signin" };
  return { kind: "error", message: (result && copy.errors[result.error as keyof CommentsCopy["errors"]]) || copy.generic };
}

type ThreadContext = {
  postId: string;
  all: CommentItem[];
  signIn: string | null;
  copy: CommentsCopy;
  refresh: () => void;
  /** Takes a deleted comment off the thread before the server's copy comes back. */
  removed: (id: string) => void;
  locale: Locale;
  rank: RankCopy;
  writers: CommentWriters | null;
};

/** "Commenting as <name>": the profile's picture and name, a choice when there are several. */
function CommentingAs({ writers, as, onChange, locale }: { writers: CommentWriters; as: string; onChange: (id: string) => void; locale: Locale }) {
  const copy = DEC18_NETWORK_COPY[locale].comments;
  const me = writers.profiles.find((profile) => profile.id === as) ?? writers.profiles[0];
  if (!me) return null;
  return (
    <div className="rgn-comment-as">
      <Avatar name={me.name} handle={me.handle} logoUrl={me.logoUrl} size="small" round />
      <span>{copy.as}</span>
      {writers.profiles.length > 1 ? (
        <select name="as" value={me.id} aria-label={copy.choose} onChange={(event) => onChange(event.target.value)}>
          {writers.profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name}
            </option>
          ))}
        </select>
      ) : (
        <b>{me.name}</b>
      )}
    </div>
  );
}

function CommentForm({
  postId,
  parentId,
  placeholder,
  submit,
  cancel,
  onDone,
  copy,
  locale,
  formId,
  autoFocus = false,
  writers,
}: {
  postId: string;
  parentId: string | null;
  placeholder: string;
  submit: string;
  cancel?: () => void;
  onDone: () => void;
  copy: CommentsCopy;
  locale: Locale;
  /** The discussion page's root form ("commentForm", which its Comments button scrolls to). */
  formId?: string;
  autoFocus?: boolean;
  writers: CommentWriters | null;
}) {
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<MentionRef[]>([]);
  const [as, setAs] = useState(writers?.current ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      id={parentId || !formId ? undefined : formId}
      className={`stack ${parentId ? "comment-reply-form" : "root-comment-form"}`}
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        start(async () => {
          const result = await addCommentAction({ postId, body: encodeMentions(body, mentions), parentId, asProfileId: as || null });
          if (!result.ok) {
            if (result.error === "signin") return go("/sign-in");
            setError(copy.errors[result.error as keyof CommentsCopy["errors"]] ?? copy.generic);
            return;
          }
          setBody("");
          setMentions([]);
          toast.success(parentId ? FEED_COPY[locale].comments.replyPublished : FEED_COPY[locale].comments.commentPublished);
          announcePoints();
          onDone();
        });
      }}
    >
      {writers ? <CommentingAs writers={writers} as={as} onChange={setAs} locale={locale} /> : null}
      <MentionBox name="text" required maxLength={COMMENT_MAX} placeholder={placeholder} aria-label={placeholder} value={body} onValue={setBody} mentions={mentions} onMentions={setMentions} locale={locale} autoFocus={Boolean(parentId) || autoFocus} />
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
  const { postId, all, signIn, copy, refresh, removed, locale, rank, writers } = context;
  const [vote, setVote] = useState({ on: item.upvoted, count: item.upvotes });
  const [replying, setReplying] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const upvoteWord = FEED_COPY[locale].comments.upvote;
  const voteCopy = DEC12_NETWORK_COPY[locale].comments;
  const countWords = vote.count === 1 ? voteCopy.countOne : format(voteCopy.count, { n: formatNumber(vote.count, locale) });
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
            {/* One's own comment cannot be upvoted (Daniel, 12 Dec 2026, tried it on his own profiles): said in the tooltip and to screen readers, the count still shown, the button focusable (a disabled button shows no tooltip). */}
            <button
              type="button"
              className={`comment-vote ${vote.on ? "active" : ""} ${item.own ? "own" : ""}`.replace(/\s+/g, " ").trim()}
              aria-pressed={item.own ? undefined : vote.on}
              aria-disabled={item.own || undefined}
              aria-label={item.own ? `${countWords}. ${voteCopy.own}` : `${upvoteWord} (${countWords})`}
              disabled={pending}
              title={item.own ? voteCopy.own : upvoteWord}
              onClick={() => {
                if (item.own) return setNote(voteCopy.own);
                if (signIn) return askToJoin(signIn);
                start(async () => {
                  const result = await upvoteCommentAction(item.id);
                  if (result.ok) setVote({ on: result.on, count: result.count });
                  else setNote(copy.errors[result.error as keyof CommentsCopy["errors"]] ?? copy.generic);
                });
              }}
            >
              <EngageIcon name="up" className="sm" /> <b className="comment-vote-count">{formatNumber(vote.count, locale)}</b> <span>{upvoteWord}</span>
            </button>
            <button type="button" onClick={() => (signIn ? askToJoin(signIn) : setReplying(true))}>
              <EngageIcon name="message" className="sm" /> {copy.reply}
            </button>
            {item.own || item.manage ? (
              <button
                type="button"
                title={item.own ? undefined : format(DEC18_NETWORK_COPY[locale].comments.delete, { name: item.author.businessName })}
                aria-label={item.own ? undefined : format(DEC18_NETWORK_COPY[locale].comments.delete, { name: item.author.businessName })}
                disabled={pending}
                onClick={() => {
                  setNote(null);
                  start(async () => {
                    const outcome = commentDeleteOutcome(await deleteCommentAction(item.id).catch(() => null), copy, locale);
                    if (outcome.kind === "signin") return go("/sign-in");
                    if (outcome.kind === "error") {
                      setNote(outcome.message);
                      toast.error(outcome.message);
                      return;
                    }
                    removed(item.id);
                    announcePoints();
                    toast.success(outcome.toast);
                    refresh();
                  });
                }}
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
              writers={writers}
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
  writers = null,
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
  /** Who the viewer may comment as; null for a visitor or a member without a profile. */
  writers?: CommentWriters | null;
}) {
  const router = useRouter();
  const feed = FEED_COPY[locale].card;
  // The feed card's thread, opened in place (full: the discussion page, always open).
  const [open, setOpen] = useState(false);
  // Read again after opening and after each change (null: the page's own copy).
  const [loaded, setLoaded] = useState<CommentItem[] | null>(null);
  const [, startReload] = useTransition();
  // Deleted here: hidden at once, whatever copy (the page's, the reloaded one) still lists them.
  const [deleted, setDeleted] = useState<ReadonlySet<string>>(() => new Set());
  const shown = withoutDeleted(full ? comments : (loaded ?? comments), deleted);
  const roots = shown.filter((comment) => !comment.parentId || !shown.some((other) => other.id === comment.parentId));
  const reload = () =>
    startReload(async () => {
      const result = await postThreadAction(postId, locale).catch(() => null);
      if (result?.ok) setLoaded(result.comments);
    });
  const context: ThreadContext = { postId, all: shown, signIn, copy, refresh: full ? () => router.refresh() : reload, removed: (id) => setDeleted((set) => new Set(set).add(id)), locale, rank, writers };
  const sectionId = full ? "commentsSection" : `comments-${postId}`;
  const count = (
    <>
      <EngageIcon name="message" /> {shown.length} <span className="label-hide">{feed.comments}</span>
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
          // The discussion page stays the link's address (a new tab, no script); a click opens the thread here.
          <a
            className={`post-action ${open ? "active" : ""}`.trim()}
            href={discussionHref}
            aria-expanded={open}
            aria-controls={sectionId}
            title={open ? copy.thread.hide : undefined}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              if (!open) reload();
              setOpen((value) => !value);
            }}
          >
            {count}
          </a>
        )}
        <span className="post-action" title={feed.views} aria-label={`${feed.views}: ${formatNumber(views, locale)}`}>
          <EngageIcon name="eye" /> {formatNumber(views, locale)}
        </span>
        <span className="grow" />
        {visit}
        {share}
        {save}
      </div>
      {full || open ? (
        <section className={`thread-comments ${full ? "" : "thread-inline"}`.trim()} id={sectionId}>
          <div className="row between thread-heading">
            <h3>{format(copy.discussion, { count: shown.length })}</h3>
            {full ? null : (
              <Link className="textlink small" href={discussionHref}>
                {copy.thread.full}
              </Link>
            )}
          </div>
          {roots.map((comment) => (
            <Comment key={comment.id} item={comment} depth={0} context={context} />
          ))}
          {signIn ? (
            <button type="button" className="btn primary sm" onClick={() => askToJoin(signIn)}>
              {copy.send}
            </button>
          ) : (
            <CommentForm
              postId={postId}
              parentId={null}
              placeholder={copy.placeholder}
              submit={copy.send}
              onDone={context.refresh}
              copy={copy}
              locale={locale}
              formId={full ? "commentForm" : undefined}
              autoFocus={!full}
              writers={writers}
            />
          )}
        </section>
      ) : null}
    </>
  );
}
