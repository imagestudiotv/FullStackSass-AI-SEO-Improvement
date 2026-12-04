"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { publishPostAction } from "@/lib/club/actions";
import { POST_MAX } from "@/lib/club/config";

import { Avatar } from "./avatar";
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

/**
 * "Start a post" (the design's .composer-social): for a visitor it leads to
 * sign-in; for a member it opens the writing box. Posts go live at once
 * (Daniel's default), as the member's acting profile.
 */
export function Composer({
  copy,
  author,
  signInHref,
}: {
  copy: ComposerCopy;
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

  const begin = (linkToo = false) => {
    if (signInHref) return window.location.assign(signInHref);
    setOpen(true);
    if (linkToo) setWithLink(true);
  };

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
              const result = await publishPostAction({ body, linkUrl: withLink ? link : null });
              if (!result.ok) {
                setError(copy.errors[result.error] ?? copy.errors.generic);
                return;
              }
              setBody("");
              setLink("");
              setWithLink(false);
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <textarea
            name="text"
            value={body}
            maxLength={POST_MAX}
            placeholder={copy.placeholder}
            aria-label={copy.startPost}
            autoFocus
            onChange={(event) => setBody(event.target.value)}
          />
          {withLink ? (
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
              {body.length}/{POST_MAX}
            </span>
            <div className="row">
              <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>
                {copy.close}
              </button>
              <button type="submit" className="btn primary sm" disabled={pending || body.trim().length === 0}>
                <Icon name="send" /> {copy.post}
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
      </div>
    </div>
  );
}
