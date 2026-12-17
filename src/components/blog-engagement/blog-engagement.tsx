"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";

import { safeNext } from "@/lib/auth/next";
import {
  deleteMyComment,
  loadPostEngagement,
  postComment,
  toggleCommentUpvote,
  togglePostUpvote,
} from "@/lib/blog/engagement-actions";
import type { PostEngagement, ProfileByline, PublicComment } from "@/lib/blog/engagement";
import type { CommentsCopy } from "@/lib/i18n/blog-engagement";
import { TEAM_BADGE_COPY } from "@/lib/i18n/blog-page-blocks";
import type { Locale } from "@/lib/i18n/config";

import styles from "./blog-engagement.module.css";

/** The comments a reader sees: not the places kept for removed ones whose replies are shown. */
export const shownCount = (comments: PublicComment[]): number => comments.filter((comment) => !comment.gone).length;

/**
 * The comments as threads: the ones that answer nothing, newest first as
 * the server lists them, each with its replies, oldest first. A reply whose
 * comment is not in the list stands on its own.
 */
export function commentThreads(comments: PublicComment[]): { comment: PublicComment; replies: PublicComment[] }[] {
  const listed = new Set(comments.map((comment) => comment.id));
  const isReply = (comment: PublicComment) => Boolean(comment.parentId && listed.has(comment.parentId));
  return comments
    .filter((comment) => !isReply(comment))
    .map((comment) => ({ comment, replies: comments.filter((reply) => isReply(reply) && reply.parentId === comment.id).reverse() }))
    .filter((thread) => !thread.comment.gone || thread.replies.length > 0);
}

/** The list after one's own comment was deleted: its place stays while it has replies. */
export function withoutComment(comments: PublicComment[], id: string): PublicComment[] {
  const answered = comments.some((comment) => comment.parentId === id);
  const left = answered
    ? comments.map((comment) => (comment.id === id ? { id, createdAt: comment.createdAt, parentId: comment.parentId, authorName: "", body: "", upvotes: 0, upvoted: false, own: false, gone: true } : comment))
    : comments.filter((comment) => comment.id !== id);
  return left.filter((comment) => !comment.gone || left.some((reply) => reply.parentId === comment.id));
}

const COMMENT_MAX = 750;
const DATE_LOCALES: Record<Locale, string> = { en: "en-GB", es: "es-ES", fr: "fr-FR", it: "it-IT", de: "de-DE", ro: "ro-RO" };

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/**
 * A post's comments and upvote state, and what changes them (client,
 * 2026-11-11). The page renders the public part (the counts and the
 * comments, with no viewer); this then asks the server who is reading
 * (lib/blog/engagement-actions.ts), so the page itself is the same for
 * everyone. Signed out, an upvote leads to sign-in (and back).
 *
 * Shared by the blog post's section (BlogEngagement, below) and a business's
 * profile in the customer directory (app/(marketing)/discover), whose
 * upvotes and comments are its customer story's own.
 */
export function usePostEngagement({
  postId,
  path,
  copy,
  initial,
  upvoteReturn,
  onUpvoted,
}: {
  postId: string;
  /** The page's own path: where sign-in and sign-up return to (at its comments). */
  path: string;
  copy: CommentsCopy;
  /** The public state, without a viewer; null when it could not be read. */
  initial: PostEngagement | null;
  /** Where sign-in returns to after a signed-out upvote; the comments by default. */
  upvoteReturn?: string;
  /** After the server has settled an upvote of the post. */
  onUpvoted?: (result: { upvoted: boolean; count: number }) => void;
}) {
  const router = useRouter();
  const [state, setState] = useState<PostEngagement>(
    initial ?? { postId, upvotes: 0, upvoted: false, comments: [], signedIn: false },
  );
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [posting, startPosting] = useTransition();
  /** The Network profile one writes as; "" is the account's own name. */
  const [writeAs, setWriteAs] = useState("");
  /** The comment being answered, its text and what went wrong with it. */
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const loaded = useRef(false);

  const back = safeNext(`${path}#comments`);
  const signInHref = `/sign-in?next=${encodeURIComponent(back)}`;
  const signUpHref = `/sign-up?next=${encodeURIComponent(back)}`;
  const upvoteSignInHref = upvoteReturn ? `/sign-in?next=${encodeURIComponent(safeNext(upvoteReturn))}` : signInHref;

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    loadPostEngagement(postId)
      .then((result) => {
        if (result.ok) setState(result.data);
      })
      .catch(() => {
        // The public state stays; acting still works (each action checks the session).
      });
  }, [postId]);

  const toSignIn = () => router.push(signInHref);

  async function votePost() {
    if (!state.signedIn) return router.push(upvoteSignInHref);
    const on = !state.upvoted;
    setBusy("post");
    // At once on screen; put back if the server says otherwise.
    setState((current) => ({ ...current, upvoted: on, upvotes: Math.max(0, current.upvotes + (on ? 1 : -1)) }));
    try {
      const result = await togglePostUpvote(postId, on);
      if (result.ok) {
        setState((current) => ({ ...current, upvoted: result.data.upvoted, upvotes: result.data.count }));
        onUpvoted?.(result.data);
      } else if (result.error === "signed_out") router.push(upvoteSignInHref);
      else setState((current) => ({ ...current, upvoted: !on, upvotes: Math.max(0, current.upvotes + (on ? -1 : 1)) }));
    } catch {
      setState((current) => ({ ...current, upvoted: !on, upvotes: Math.max(0, current.upvotes + (on ? -1 : 1)) }));
    } finally {
      setBusy(null);
    }
  }

  function patchComment(id: string, change: Partial<PublicComment>) {
    setState((current) => ({ ...current, comments: current.comments.map((c) => (c.id === id ? { ...c, ...change } : c)) }));
  }

  async function voteComment(comment: PublicComment) {
    if (!state.signedIn) return toSignIn();
    const on = !comment.upvoted;
    setBusy(comment.id);
    patchComment(comment.id, { upvoted: on, upvotes: Math.max(0, comment.upvotes + (on ? 1 : -1)) });
    try {
      const result = await toggleCommentUpvote(comment.id, on);
      if (result.ok) patchComment(comment.id, { upvoted: result.data.upvoted, upvotes: result.data.count });
      else if (result.error === "signed_out") toSignIn();
      else patchComment(comment.id, { upvoted: comment.upvoted, upvotes: comment.upvotes });
    } catch {
      patchComment(comment.id, { upvoted: comment.upvoted, upvotes: comment.upvotes });
    } finally {
      setBusy(null);
    }
  }

  async function remove(comment: PublicComment) {
    setBusy(comment.id);
    try {
      const result = await deleteMyComment(comment.id);
      if (result.ok || result.error === "not_found") {
        setState((current) => ({ ...current, comments: withoutComment(current.comments, comment.id) }));
      } else if (result.error === "signed_out") {
        toSignIn();
      }
    } catch {
      setError(copy.errors.failed);
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  }

  function send(written: string, parentId: string | null, fail: (message: string | null) => void, done: () => void) {
    const text = written.trim();
    if (!text) return fail(copy.errors.empty);
    if ([...text].length > COMMENT_MAX) return fail(copy.errors.tooLong);
    fail(null);
    startPosting(async () => {
      try {
        const result = await postComment(postId, text, { parentId, asProfileId: writeAs || null });
        if (result.ok) {
          setState(result.data);
          done();
          return;
        }
        if (result.error === "signed_out") return toSignIn();
        fail(
          {
            empty: copy.errors.empty,
            too_long: copy.errors.tooLong,
            rate_limited: copy.errors.rateLimited,
            not_found: copy.errors.notFound,
            profile: copy.thread.errors.profile,
            parent: copy.thread.errors.parent,
          }[result.error],
        );
      } catch {
        fail(copy.errors.failed);
      }
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(body, null, setError, () => setBody(""));
  }

  /** Opens the reply box under a comment (signed out: sign-in first); on the open one, closes it. */
  function answer(comment: PublicComment) {
    if (!state.signedIn) return toSignIn();
    setReplyTo((current) => (current === comment.id ? null : comment.id));
    setReplyBody("");
    setReplyError(null);
  }

  function submitReply(event: FormEvent) {
    event.preventDefault();
    if (!replyTo) return;
    send(replyBody, replyTo, setReplyError, () => {
      setReplyBody("");
      setReplyTo(null);
    });
  }

  return {
    state,
    body,
    setBody,
    error,
    setError,
    posting,
    busy,
    confirming,
    setConfirming,
    signInHref,
    signUpHref,
    votePost,
    voteComment,
    remove,
    submit,
    writeAs,
    setWriteAs,
    replyTo,
    replyBody,
    setReplyBody,
    replyError,
    setReplyError,
    answer,
    submitReply,
  };
}

export type PostEngagementControls = ReturnType<typeof usePostEngagement>;

/**
 * "Commenting as <name>" with its picture: a choice between the account's
 * own name and its Network profiles when it has any, else the name alone.
 * The server checks the choice (lib/blog/engagement.ts addComment).
 */
function WritingAs({ engagement, copy }: { engagement: PostEngagementControls; copy: CommentsCopy }) {
  const { writeAs, setWriteAs, posting } = engagement;
  const writers = engagement.state.writers;
  if (!writers) return null;
  const account = writers.account || copy.member;
  const chosen = writers.profiles.find((profile) => profile.id === writeAs);
  return (
    <div className={styles.writer}>
      <span>{copy.thread.as}</span>
      {chosen?.pictureUrl ? (
        // The profile's own small logo (our storage).
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.avatar} src={chosen.pictureUrl} alt="" width={24} height={24} loading="lazy" decoding="async" />
      ) : null}
      {writers.profiles.length ? (
        <select className={styles.writerSelect} aria-label={copy.thread.choose} value={chosen ? chosen.id : ""} disabled={posting} onChange={(event) => setWriteAs(event.target.value)}>
          <option value="">{account}</option>
          {writers.profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name}
            </option>
          ))}
        </select>
      ) : (
        <span className={styles.name}>{account}</span>
      )}
    </div>
  );
}

/** The reply box under the comment it answers, in the compose box's style. */
function ReplyBox({ engagement, copy, to }: { engagement: PostEngagementControls; copy: CommentsCopy; to: PublicComment }) {
  const fieldId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const { replyBody, setReplyBody, replyError, setReplyError, posting, submitReply, answer } = engagement;
  const length = [...replyBody].length;
  const label = fill(copy.thread.replyTo, { name: to.authorName || copy.member });
  useEffect(() => field.current?.focus(), []);
  return (
    <form className={`${styles.compose} ${styles.replyBox}`} onSubmit={submitReply} noValidate>
      <WritingAs engagement={engagement} copy={copy} />
      <textarea
        ref={field}
        id={fieldId}
        className={styles.textarea}
        value={replyBody}
        placeholder={label}
        aria-label={label}
        rows={2}
        onChange={(event) => {
          setReplyBody(event.target.value);
          if (replyError) setReplyError(null);
        }}
        aria-invalid={length > COMMENT_MAX || undefined}
        aria-describedby={`${fieldId}-count`}
      />
      <div className={styles.composeRow}>
        <span id={`${fieldId}-count`} className={`${styles.counter} ${length > COMMENT_MAX ? styles.counterOver : ""}`}>
          {fill(copy.counter, { n: length, max: COMMENT_MAX })}
        </span>
        <div className={styles.actions}>
          <button className={styles.link} type="button" onClick={() => answer(to)} disabled={posting}>
            {copy.cancel}
          </button>
          <button className={styles.primary} type="submit" disabled={posting}>
            {posting ? copy.posting : copy.thread.postReply}
          </button>
        </div>
      </div>
      {replyError ? (
        <p className={styles.error} role="alert">
          {replyError}
        </p>
      ) : null}
    </form>
  );
}

/** The signed-in compose box; `actions` go before the submit button. */
export function CommentCompose({ engagement, copy, actions }: { engagement: PostEngagementControls; copy: CommentsCopy; actions?: ReactNode }) {
  const fieldId = useId();
  const { body, setBody, error, setError, posting, submit } = engagement;
  const length = [...body].length;
  return (
    <form className={styles.compose} onSubmit={submit} noValidate>
      <WritingAs engagement={engagement} copy={copy} />
      <label htmlFor={fieldId} className="sr-only">
        {copy.label}
      </label>
      <textarea
        id={fieldId}
        className={styles.textarea}
        value={body}
        placeholder={copy.placeholder}
        rows={3}
        onChange={(event) => {
          setBody(event.target.value);
          if (error) setError(null);
        }}
        aria-invalid={length > COMMENT_MAX || undefined}
        aria-describedby={`${fieldId}-count`}
      />
      <div className={styles.composeRow}>
        <span id={`${fieldId}-count`} className={`${styles.counter} ${length > COMMENT_MAX ? styles.counterOver : ""}`}>
          {fill(copy.counter, { n: length, max: COMMENT_MAX })}
        </span>
        <div className={styles.actions}>
          {actions}
          <button className={styles.primary} type="submit" disabled={posting}>
            {posting ? copy.posting : copy.post}
          </button>
        </div>
      </div>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * A blog profile's byline (lib/blog/team-profiles.ts): its round picture and
 * its name, linked to where profileHref says (its website for now; its own
 * page once the Growth Club has one). A link off this site is marked as the
 * blog's other outbound links are (lib/articles/sanitize.ts): a new tab,
 * rel="noopener nofollow".
 */
function ProfileName({ comment, profile }: { comment: PublicComment; profile: ProfileByline }) {
  const content = (
    <>
      {profile.pictureUrl ? (
        // A small, fixed-size avatar from the site or an https address set by an administrator.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.avatar} src={profile.pictureUrl} alt="" width={24} height={24} loading="lazy" decoding="async" />
      ) : null}
      <span className={styles.name}>{comment.authorName}</span>
    </>
  );
  if (!profile.href) return <span className={styles.profile}>{content}</span>;
  return (
    <a
      className={`${styles.profile} ${styles.profileLink}`}
      href={profile.href}
      {...(profile.external ? { target: "_blank", rel: "noopener nofollow" } : {})}
    >
      {content}
    </a>
  );
}

/** The shown comments, newest first, each with its replies, their upvotes, "Reply" and the author's delete; `empty` when there are none. */
export function CommentList({
  engagement,
  copy,
  locale,
  empty,
}: {
  engagement: PostEngagementControls;
  copy: CommentsCopy;
  locale: Locale;
  /** Replaces the empty line (its own design's). */
  empty?: ReactNode;
}) {
  const { state, busy, confirming, setConfirming, voteComment, remove, replyTo, answer } = engagement;
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(DATE_LOCALES[locale], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  const item = (comment: PublicComment, replies: ReactNode = null) =>
    comment.gone ? (
      <li key={comment.id} className={styles.comment}>
        <p className={styles.gone}>{copy.thread.removed}</p>
        {replies}
      </li>
    ) : (
      <li key={comment.id} className={styles.comment}>
        <div className={styles.meta}>
          {comment.profile ? (
            <ProfileName comment={comment} profile={comment.profile} />
          ) : (
            <span className={styles.name}>{comment.authorName || copy.member}</span>
          )}
          {/* RepGet's blog profiles say so (lib/blog/team-profiles.ts). */}
          {comment.badge ? <span className={styles.badge}>{TEAM_BADGE_COPY[locale][comment.badge]}</span> : null}
          <time className={styles.date} dateTime={comment.createdAt} suppressHydrationWarning>
            {date(comment.createdAt)}
          </time>
        </div>
        <p className={styles.text}>{comment.body}</p>
        <div className={styles.commentActions}>
          <button
            className={`${styles.upvote} ${styles.small}`}
            type="button"
            aria-pressed={comment.upvoted}
            aria-label={comment.upvoted ? copy.removeUpvote : copy.upvoteComment}
            onClick={() => voteComment(comment)}
            disabled={busy === comment.id}
          >
            <span className={styles.arrow} aria-hidden="true">
              ↑
            </span>
            <span className={styles.total}>{comment.upvotes}</span>
          </button>
          <button className={styles.link} type="button" aria-expanded={replyTo === comment.id} onClick={() => answer(comment)}>
            {copy.thread.reply}
          </button>
          {comment.own ? (
            confirming === comment.id ? (
              <>
                <span className={styles.confirm}>{copy.confirmDelete}</span>
                <button className={styles.link} type="button" onClick={() => remove(comment)} disabled={busy === comment.id}>
                  {copy.delete}
                </button>
                <button className={styles.link} type="button" onClick={() => setConfirming(null)}>
                  {copy.cancel}
                </button>
              </>
            ) : (
              <button className={styles.link} type="button" onClick={() => setConfirming(comment.id)}>
                {copy.delete}
              </button>
            )
          ) : null}
        </div>
        {replyTo === comment.id ? <ReplyBox engagement={engagement} copy={copy} to={comment} /> : null}
        {replies}
      </li>
    );

  const threads = commentThreads(state.comments);
  if (threads.length === 0) return empty ?? <p className={styles.empty}>{copy.empty}</p>;
  return (
    <ul className={styles.list}>
      {threads.map(({ comment, replies }) => item(comment, replies.length ? <ul className={styles.replies}>{replies.map((reply) => item(reply))}</ul> : null))}
    </ul>
  );
}

/**
 * A blog post's comments and upvote (client, 2026-11-11), in the reader's
 * language. Signed out: the design's gate, and Upvote leads to sign-in (and
 * back here). Signed in: a compact compose box in the gate's place.
 *
 * Comments are plain text, rendered as text (React escapes them; no links).
 */
export function BlogEngagement({
  postId,
  locale,
  copy,
  path,
  initial,
}: {
  postId: string;
  locale: Locale;
  copy: CommentsCopy;
  /** The post's own path: where sign-in and sign-up return to. */
  path: string;
  /** The public state, without a viewer; null when it could not be read. */
  initial: PostEngagement | null;
}) {
  const engagement = usePostEngagement({ postId, path, copy, initial });
  const { state, busy, votePost, signInHref, signUpHref } = engagement;
  const titleId = useId();

  const postUpvote = (
    <button
      className={styles.upvote}
      type="button"
      aria-pressed={state.upvoted}
      aria-label={state.upvoted ? copy.removeUpvote : copy.upvotePost}
      onClick={votePost}
      disabled={busy === "post"}
    >
      <span className={styles.arrow} aria-hidden="true">
        ↑
      </span>
      <span aria-hidden="true">{state.upvoted ? copy.upvoted : copy.upvote}</span>
      <span className={styles.total}>{state.upvotes}</span>
    </button>
  );

  return (
    <section id="comments" className={styles.root} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h2 id={titleId}>{copy.title}</h2>
        <span className={styles.count}>{fill(copy.shown, { n: shownCount(state.comments) })}</span>
      </div>
      <p className={styles.subtitle}>{copy.subtitle}</p>

      {state.signedIn ? (
        <CommentCompose engagement={engagement} copy={copy} actions={postUpvote} />
      ) : (
        <div className={styles.gate}>
          <div className={styles.gateCopy}>
            <strong>{copy.gateTitle}</strong>
            <p>
              {copy.gateBefore}
              <a href={signUpHref}>{copy.gateLink}</a>
              {copy.gateAfter}
            </p>
          </div>
          <div className={styles.actions}>
            {postUpvote}
            <a className={styles.primary} href={signInHref}>
              {copy.signIn}
            </a>
          </div>
        </div>
      )}

      <CommentList engagement={engagement} copy={copy} locale={locale} />
    </section>
  );
}
