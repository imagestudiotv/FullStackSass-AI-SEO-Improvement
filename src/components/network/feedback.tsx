"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { FEEDBACK_MAX } from "@/lib/club/feedback-rules";
import { deleteFeedbackAction, postFeedbackAction, reportFeedbackAction, voteFeedbackAction } from "@/lib/club/profile-actions";
import type { Locale } from "@/lib/i18n/config";
import { DEC18_NETWORK_COPY } from "@/lib/i18n/dec18-network";
import { format, formatNumber } from "@/lib/i18n/format";
import type { ProfileCopy } from "@/lib/i18n/network-profile";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { RankButton, type RankCopy } from "./rank-button";
import { showToast } from "./profile-toast";
import { askToJoin } from "./shell-events";

/**
 * The profile's feedback (the design's feedbackPanel, feedbackList,
 * feedbackBranch): the form for other members, the owner's note, nested
 * threads (flat from the third level) with upvote, reply, delete one's own
 * and report. The server builds the threads (lib/club/feedback-rules.ts);
 * every change refreshes the page.
 */

export type FeedbackView = {
  id: string;
  gone: boolean;
  body: string;
  when: string;
  upvotes: number;
  upvoted: boolean;
  /** Written as the profile the viewer acts as. */
  own: boolean;
  /** Written as another of the viewer's profiles: they may also delete it. */
  manage?: boolean;
  author: { handle: string; businessName: string; logoUrl: string | null; href: string; rp: number };
  children: FeedbackView[];
};

export type FeedbackCopy = ProfileCopy["feedback"] & { generic: string; signin: string; close: string };

type Common = {
  profileId: string;
  locale: Locale;
  copy: FeedbackCopy;
  rankCopy: RankCopy;
  signInHref: string | null;
};

function errorText(copy: FeedbackCopy, error: string | undefined): string {
  return (error && (copy.errors as Record<string, string>)[error]) || copy.generic;
}

function Branch({ node, depth, common, replying, setReplying }: { node: FeedbackView; depth: number; common: Common; replying: string | null; setReplying: (id: string | null) => void }) {
  const { copy, locale, rankCopy, signInHref, profileId } = common;
  const router = useRouter();
  const [vote, setVote] = useState({ on: node.upvoted, count: node.upvotes });
  const [reply, setReply] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const deleteOther = format(DEC18_NETWORK_COPY[locale].feedback.delete, { name: node.author.businessName });
  const guard = () => {
    if (signInHref) {
      askToJoin(signInHref);
      return false;
    }
    return true;
  };
  return (
    <div className={`feedback-thread ${depth ? "feedback-nested" : ""}`.trim()} id={`feedback-${node.id}`}>
      <div className="feedback-item">
        <Link className="comment-author-avatar" href={node.author.href} aria-label={format(copy.viewProfileAria, { name: node.author.businessName })}>
          <Avatar name={node.author.businessName} handle={node.author.handle} logoUrl={node.author.logoUrl} size="small" round />
        </Link>
        <div className="grow">
          <div className="row flexwrap feedback-author" style={{ gap: 5 }}>
            <Link className="person-name" href={node.author.href}>
              {node.author.businessName}
            </Link>
            <RankButton name={node.author.businessName} handle={node.author.handle} logoUrl={node.author.logoUrl} total={node.author.rp} locale={locale} copy={rankCopy} />
            <span className="muted small">{node.when}</span>
            {(node.own || node.manage) && !node.gone ? (
              <button
                type="button"
                className="iconbtn"
                title={node.own ? copy.deleteAria : deleteOther}
                aria-label={node.own ? copy.deleteAria : deleteOther}
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const result = await deleteFeedbackAction(node.id).catch(() => null);
                    if (result?.ok) {
                      showToast(copy.deleted);
                      router.refresh();
                    } else showToast(copy.generic, "error");
                  })
                }
              >
                <Icon name="close" />
              </button>
            ) : null}
          </div>
          <p style={{ whiteSpace: "pre-line" }}>{node.gone ? <span className="muted">{copy.removed}</span> : node.body}</p>
          {node.gone ? null : (
            <div className="comment-actions feedback-actions">
              <button
                type="button"
                className={`comment-vote ${vote.on ? "active" : ""}`.trim()}
                aria-pressed={vote.on}
                disabled={node.own || pending}
                title={node.own ? copy.ownVote : undefined}
                onClick={() => {
                  if (!guard()) return;
                  start(async () => {
                    const result = await voteFeedbackAction(node.id).catch(() => null);
                    if (result?.ok) setVote({ on: result.on, count: result.count });
                    else showToast(copy.generic, "error");
                  });
                }}
              >
                <Icon name="up" className="sm" /> <span className="feedback-vote-count">{formatNumber(vote.count, locale)}</span> <span>{copy.upvote}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!guard()) return;
                  setReplying(replying === node.id ? null : node.id);
                }}
              >
                <Icon name="message" className="sm" /> {copy.reply}
              </button>
              {node.own || node.manage || signInHref ? null : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const result = await reportFeedbackAction(node.id).catch(() => null);
                      showToast(result?.ok ? copy.reported : copy.generic, result?.ok ? "success" : "error");
                    })
                  }
                >
                  <Icon name="flag" className="sm" /> {copy.report}
                </button>
              )}
            </div>
          )}
          {replying === node.id ? (
            <form
              className="comment-reply-form feedback-reply-form stack"
              onSubmit={(event) => {
                event.preventDefault();
                setError(null);
                start(async () => {
                  const result = await postFeedbackAction({ profileId, parentId: node.id, body: reply }).catch(() => null);
                  if (result?.ok) {
                    setReply("");
                    setReplying(null);
                    showToast(copy.replyPublished);
                    router.refresh();
                  } else setError(errorText(copy, result && !result.ok ? result.error : undefined));
                });
              }}
            >
              <textarea
                value={reply}
                onChange={(event) => setReply(event.target.value)}
                required
                maxLength={FEEDBACK_MAX}
                placeholder={format(copy.replyPlaceholder, { name: node.author.businessName })}
                aria-label={copy.replyAria}
                autoFocus
              />
              {error ? (
                <p className="rgn-error" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="row" style={{ justifyContent: "flex-end" }}>
                <button type="button" className="btn ghost sm" onClick={() => setReplying(null)}>
                  {copy.cancel}
                </button>
                <button type="submit" className="btn primary sm" disabled={pending || !reply.trim()}>
                  <Icon name="send" className="sm" /> {copy.reply}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
      {node.children.map((child) => (
        <div key={child.id} className={`thread-children ${depth >= 2 ? "flat-child" : ""}`.trim()}>
          <Branch node={child} depth={depth + 1} common={common} replying={replying} setReplying={setReplying} />
        </div>
      ))}
    </div>
  );
}

export function FeedbackPanel({
  profileId,
  profileName,
  owner,
  me,
  threads,
  count,
  preview,
  allHref,
  locale,
  copy,
  rankCopy,
  signInHref,
}: {
  profileId: string;
  profileName: string;
  /** The viewer acts as this profile: they may only reply. */
  owner: boolean;
  /** The viewer's acting profile (the form's avatar); null signed out. */
  me: { name: string; handle: string; logoUrl: string | null } | null;
  threads: FeedbackView[];
  count: number;
  /** The Overview's preview: the first two threads and "View all feedback". */
  preview: boolean;
  allHref: string;
  locale: Locale;
  copy: FeedbackCopy;
  rankCopy: RankCopy;
  signInHref: string | null;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [replying, setReplying] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = preview ? threads.slice(0, 2) : threads;
  const common: Common = { profileId, locale, copy, rankCopy, signInHref };
  return (
    <div className="panel pad" id="profileFeedbackPanel">
      <div className="section-head">
        <h3>
          {copy.title} <span className="muted small">({formatNumber(count, locale)})</span>
        </h3>
        {preview ? (
          <Link className="textlink" href={allHref}>
            {copy.viewAll} <Icon name="arrow" className="sm" />
          </Link>
        ) : null}
      </div>
      {owner ? (
        <p className="muted small">{copy.ownerNote}</p>
      ) : (
        <form
          className="feedback-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (signInHref) return askToJoin(signInHref);
            setError(null);
            start(async () => {
              const result = await postFeedbackAction({ profileId, body: text }).catch(() => null);
              if (result?.ok) {
                setText("");
                showToast(copy.published);
                router.refresh();
              } else setError(errorText(copy, result && !result.ok ? result.error : undefined));
            });
          }}
        >
          <div className="row" style={{ alignItems: "flex-start" }}>
            {me ? (
              <Avatar name={me.name} handle={me.handle} logoUrl={me.logoUrl} size="small" round />
            ) : (
              <span className="avatar guest-avatar">
                <Icon name="user" />
              </span>
            )}
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={format(copy.placeholder, { name: profileName })}
              required
              maxLength={FEEDBACK_MAX}
              aria-label={copy.aria}
            />
          </div>
          {error ? (
            <p className="rgn-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="row between flexwrap">
            <span className="muted small">{copy.hint}</span>
            <button type="submit" className="btn primary sm" disabled={pending || (!signInHref && !text.trim())}>
              <Icon name="send" className="sm" /> {copy.post}
            </button>
          </div>
        </form>
      )}
      {shown.length ? (
        <div className="feedback-list">
          {shown.map((node) => (
            <Branch key={node.id} node={node} depth={0} common={common} replying={replying} setReplying={setReplying} />
          ))}
        </div>
      ) : (
        <div className="profile-empty-note">{copy.empty}</div>
      )}
    </div>
  );
}
