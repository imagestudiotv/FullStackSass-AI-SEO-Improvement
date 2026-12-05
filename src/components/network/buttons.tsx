"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { followProfileAction, upvotePostAction, upvoteProfileAction } from "@/lib/club/actions";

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
  toasts,
}: {
  profileId: string;
  initialOn: boolean;
  labels: { follow: string; following: string };
  signInHref: string | null;
  small?: boolean;
  onCount?: (followers: number) => void;
  /** The design's toasts, already worded: "Following X" / "Unfollowed X". */
  toasts?: { on: string; off: string };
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
            if (toasts) toast.success(result.on ? toasts.on : toasts.off);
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
