"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { publishPostAction } from "@/lib/club/actions";
import { POST_MAX } from "@/lib/club/config";
import { POLL_MAX_OPTIONS, POLL_MIN_OPTIONS, POLL_OPTION_MAX, POLL_QUESTION_MAX } from "@/lib/club/engage-config";
import { publishPollAction } from "@/lib/club/engage-actions";
import { format } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";

export type ComposerCopy = {
  startPost: string;
  addLink: string;
  placeholder: string;
  linkLabel: string;
  linkPlaceholder: string;
  post: string;
  close: string;
  errors: Record<string, string>;
};

/** Network wave 2: the poll tool's words (lib/i18n/network-engage.ts polls). */
export type PollComposerCopy = { poll: string; question: string; option: string; addOption: string; removeOption: string; note: string; publish: string; errors: Record<string, string> };

/**
 * "Start a post" (the design's .composer-social): for a visitor it leads to
 * sign-in; for a member it opens the writing box. Posts go live at once
 * (Daniel's default), as the member's acting profile.
 */
export function Composer({
  copy,
  author,
  signInHref,
  poll,
}: {
  copy: ComposerCopy;
  /** Network wave 2: the Poll tool; none hides it. */
  poll?: PollComposerCopy | null;
  author: { name: string; handle: string; logoUrl: string | null } | null;
  /** Null when signed in. */
  signInHref: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [withLink, setWithLink] = useState(false);
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [pollMode, setPollMode] = useState(false);
  const [options, setOptions] = useState<string[]>(["", ""]);

  const begin = (linkToo = false, asPoll = false) => {
    if (signInHref) return window.location.assign(signInHref);
    setOpen(true);
    setPollMode(asPoll);
    if (linkToo) setWithLink(true);
  };
  const pollReady = body.trim().length > 0 && options.filter((option) => option.trim()).length >= POLL_MIN_OPTIONS;

  return (
    <div className="panel composer composer-social">
      <div className="composer-top">
        {author ? (
          <Avatar name={author.name} handle={author.handle} logoUrl={author.logoUrl} round />
        ) : (
          <span className="avatar guest-avatar round">
            <Icon name="user" />
          </span>
        )}
        <button type="button" className="compose-input compose-starter" onClick={() => begin()}>
          {copy.startPost}
        </button>
      </div>
      {open ? (
        <form
          className="rgn-compose"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            start(async () => {
              const result =
                pollMode && poll ? await publishPollAction({ question: body, options }) : await publishPostAction({ body, linkUrl: withLink ? link : null });
              if (!result.ok) {
                setError((pollMode && poll ? poll.errors[result.error] : undefined) ?? copy.errors[result.error] ?? copy.errors.generic);
                return;
              }
              setBody("");
              setLink("");
              setWithLink(false);
              setOptions(["", ""]);
              setPollMode(false);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {pollMode && poll ? (
            <div className="poll-editor">
              <input name="text" type="text" maxLength={POLL_QUESTION_MAX} value={body} placeholder={poll.question} aria-label={poll.question} autoComplete="off" autoFocus onChange={(event) => setBody(event.target.value)} />
              <div className="poll-editor-options">
                {options.map((option, index) => (
                  <div className="poll-option-row" key={index}>
                    <input
                      type="text"
                      maxLength={POLL_OPTION_MAX}
                      value={option}
                      placeholder={format(poll.option, { n: index + 1 })}
                      aria-label={format(poll.option, { n: index + 1 })}
                      autoComplete="off"
                      onChange={(event) => setOptions((list) => list.map((value, i) => (i === index ? event.target.value : value)))}
                    />
                    {index >= POLL_MIN_OPTIONS ? (
                      <button type="button" className="poll-remove" aria-label={format(poll.removeOption, { n: index + 1 })} onClick={() => setOptions((list) => list.filter((_, i) => i !== index))}>
                        <Icon name="close" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
              {options.length < POLL_MAX_OPTIONS ? (
                <button className="poll-add" type="button" onClick={() => setOptions((list) => [...list, ""])}>
                  <Icon name="plus" /> {poll.addOption}
                </button>
              ) : null}
              <div className="poll-privacy">{poll.note}</div>
            </div>
          ) : (
            <textarea
              name="text"
              value={body}
              maxLength={POST_MAX}
              placeholder={copy.placeholder}
              aria-label={copy.startPost}
              autoFocus
              onChange={(event) => setBody(event.target.value)}
            />
          )}
          {withLink && !pollMode ? (
            <label className="field">
              <span className="muted small">{copy.linkLabel}</span>
              <input type="url" name="link" value={link} placeholder={copy.linkPlaceholder} onChange={(event) => setLink(event.target.value)} />
            </label>
          ) : null}
          {error ? (
            <p className="rgn-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="row between">
            <span className="muted small">
              {body.length}/{pollMode ? POLL_QUESTION_MAX : POST_MAX}
            </span>
            <div className="row">
              <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>
                {copy.close}
              </button>
              <button type="submit" className="btn primary sm" disabled={pending || (pollMode ? !pollReady : body.trim().length === 0)}>
                <Icon name="send" /> {pollMode && poll ? poll.publish : copy.post}
              </button>
            </div>
          </div>
        </form>
      ) : null}
      <div className="compose-actions modern">
        <button type="button" className="compose-tool" onClick={() => begin(true)}>
          <Icon name="link" />
          <span>{copy.addLink}</span>
        </button>
        {poll ? (
          <button type="button" className="compose-tool" onClick={() => begin(false, true)}>
            <span className="composer-symbol symbol-poll">
              <EngageIcon name="poll" />
            </span>
            <span>{poll.poll}</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
