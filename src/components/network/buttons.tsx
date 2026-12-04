"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { deletePostAction, followProfileAction, reportPostAction, upvotePostAction, upvoteProfileAction } from "@/lib/club/actions";

import { Icon } from "./icon";

/**
 * The Network's buttons that act (lib/club/actions.ts). Signed out, each
 * one leads to sign-in and back (the design's join prompt); the server
 * decides everything again.
 */

function go(href: string) {
  window.location.assign(href);
}

/** The design's profile upvote (.profile-upvote): arrow, count, "Upvotes". */
export function UpvoteProfileButton({
  profileId,
  initialOn,
  initialCount,
  word,
  ariaLabel,
  signInHref,
  disabled = false,
}: {
  profileId: string;
  initialOn: boolean;
  initialCount: number;
  word: string;
  ariaLabel: string;
  /** Null when signed in. */
  signInHref: string | null;
  /** The member's own profile. */
  disabled?: boolean;
}) {
  const [state, setState] = useState({ on: initialOn, count: initialCount });
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`profile-upvote ${state.on ? "active" : ""}`}
      aria-label={ariaLabel}
      aria-pressed={state.on}
      disabled={disabled || pending}
      onClick={() => {
        if (signInHref) return go(signInHref);
        start(async () => {
          const result = await upvoteProfileAction(profileId);
          if (result.ok) setState({ on: result.on, count: result.count });
          else if (result.error === "signin") go(signInHref ?? "/sign-in");
        });
      }}
    >
      <Icon name="up" className="sm" />
      <b>{state.count.toLocaleString()}</b>
      <span>{word}</span>
    </button>
  );
}

/** Follow / Following (the design's .btn, soft when following). */
export function FollowButton({
  profileId,
  initialOn,
  labels,
  signInHref,
  small = true,
  onCount,
}: {
  profileId: string;
  initialOn: boolean;
  labels: { follow: string; following: string };
  signInHref: string | null;
  small?: boolean;
  onCount?: (followers: number) => void;
}) {
  const [on, setOn] = useState(initialOn);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`btn ${on ? "soft" : ""} ${small ? "sm" : ""}`.trim()}
      aria-pressed={on}
      disabled={pending}
      onClick={() => {
        if (signInHref) return go(signInHref);
        start(async () => {
          const result = await followProfileAction(profileId);
          if (result.ok) {
            setOn(result.on);
            onCount?.(result.followers);
          } else if (result.error === "signin") go("/sign-in");
        });
      }}
    >
      <Icon name={on ? "check" : "plus"} />
      {on ? labels.following : labels.follow}
    </button>
  );
}

/** A post's upvote in its footer (.post-action). */
export function PostUpvoteButton({ postId, initialOn, initialCount, word, signInHref }: { postId: string; initialOn: boolean; initialCount: number; word: string; signInHref: string | null }) {
  const [state, setState] = useState({ on: initialOn, count: initialCount });
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`post-action ${state.on ? "active" : ""}`}
      aria-pressed={state.on}
      disabled={pending}
      onClick={() => {
        if (signInHref) return go(signInHref);
        start(async () => {
          const result = await upvotePostAction(postId);
          if (result.ok) setState({ on: result.on, count: result.count });
        });
      }}
    >
      <Icon name="up" /> {state.count.toLocaleString()} <span className="label-hide">{word}</span>
    </button>
  );
}

/** Copies a link (Share / Copy link), saying so for a moment. */
export function CopyLinkButton({ path, label, copiedLabel, className = "post-action", icon = "share" }: { path: string; label: string; copiedLabel: string; className?: string; icon?: "share" | "link" }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const url = new URL(path, window.location.origin).toString();
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        } catch {
          window.prompt(label, url);
        }
      }}
    >
      <Icon name={icon} />
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
}

/** The post's "..." menu: report it, or delete one's own. */
export function PostMenu({
  postId,
  own,
  labels,
  signInHref,
}: {
  postId: string;
  own: boolean;
  labels: { options: string; report: string; reported: string; alreadyReported: string; remove: string; removed: string };
  signInHref: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);
  return (
    <div className="rgn-relative" ref={box}>
      <button type="button" className="iconbtn" title={labels.options} aria-label={labels.options} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Icon name="more" />
      </button>
      {open ? (
        <div className="rgn-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            disabled={pending}
            onClick={() => {
              if (signInHref) return go(signInHref);
              start(async () => {
                const result = await reportPostAction(postId);
                setNote(result.ok ? (result.state === "already" ? labels.alreadyReported : labels.reported) : labels.alreadyReported);
                setOpen(false);
              });
            }}
          >
            <Icon name="flag" /> {labels.report}
          </button>
          {own ? (
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await deletePostAction(postId);
                  if (result.ok) {
                    setNote(labels.removed);
                    router.refresh();
                  }
                  setOpen(false);
                })
              }
            >
              <Icon name="close" /> {labels.remove}
            </button>
          ) : null}
        </div>
      ) : null}
      {note ? (
        <span className="rgn-ok" role="status" style={{ position: "absolute", right: 0, top: "100%", whiteSpace: "nowrap" }}>
          {note}
        </span>
      ) : null}
    </div>
  );
}
