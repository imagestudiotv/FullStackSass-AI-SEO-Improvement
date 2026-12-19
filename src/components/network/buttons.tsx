"use client";

import { useEffect, useState, useTransition } from "react";

import { announcePoints } from "@/components/points/announce";
import { followProfileAction, upvotePostAction, upvoteProfileAction } from "@/lib/club/actions";

import { announceFollow, useFollowChange } from "./follow-sync";
import { Icon } from "./icon";
import { showToast } from "./profile-toast";
import { askToJoin } from "./shell-events";

/**
 * The Network's buttons that act (lib/club/actions.ts). Signed out, each
 * one opens the shell's join prompt (design showJoinPrompt; sign-in and
 * back where no shell is on the page); the server decides everything again.
 */

function go(href: string) {
  window.location.assign(href);
}

/**
 * The design's profile upvote (.profile-upvote, profileEngagement): arrow,
 * count, "Upvote" / "Upvotes"; on one's own profile disabled with a title;
 * a toast when it changes ("Profile upvoted" / "Profile upvote removed").
 */
export function UpvoteProfileButton({
  profileId,
  initialOn,
  initialCount,
  word,
  wordOne,
  ariaLabel,
  ariaLabelOn,
  ownTitle,
  toasts,
  signInHref,
  disabled = false,
}: {
  profileId: string;
  initialOn: boolean;
  initialCount: number;
  word: string;
  /** The word for a count of 1 ("Upvote"). */
  wordOne?: string;
  ariaLabel: string;
  /** The label while upvoted ("Remove upvote from {name}", filled). */
  ariaLabelOn?: string;
  /** The title on one's own profile ("You cannot upvote your own profile"). */
  ownTitle?: string;
  toasts?: { on: string; off: string };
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
      aria-label={state.on && ariaLabelOn ? ariaLabelOn : ariaLabel}
      aria-pressed={state.on}
      title={disabled ? ownTitle : undefined}
      disabled={disabled || pending}
      onClick={() => {
        if (signInHref) return askToJoin(signInHref);
        start(async () => {
          const result = await upvoteProfileAction(profileId);
          if (result.ok) {
            setState({ on: result.on, count: result.count });
            if (toasts) showToast(result.on ? toasts.on : toasts.off);
            announcePoints();
          } else if (result.error === "signin") go(signInHref ?? "/sign-in");
        });
      }}
    >
      <Icon name="up" className="sm" />
      <b>{state.count.toLocaleString()}</b>
      <span>{state.count === 1 && wordOne ? wordOne : word}</span>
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
  /** The design's toasts: "Following {name}" / "Unfollowed {name}" (already worded when `name` is left out). */
  toasts?: { on: string; off: string; name?: string };
}) {
  const [on, setOn] = useState(initialOn);
  const [pending, start] = useTransition();
  // Another Follow button for the same profile on this page (follow-sync.ts).
  useFollowChange(profileId, (change) => setOn(change.on));
  return (
    <button
      type="button"
      className={`btn ${on ? "soft" : ""} ${small ? "sm" : ""}`.trim()}
      aria-pressed={on}
      disabled={pending}
      onClick={() => {
        if (signInHref) return askToJoin(signInHref);
        start(async () => {
          const result = await followProfileAction(profileId);
          if (result.ok) {
            setOn(result.on);
            onCount?.(result.followers);
            // Every follower count and Follow button for this profile on the page.
            announceFollow({ profileId, on: result.on, followers: result.followers });
            if (toasts) showToast((result.on ? toasts.on : toasts.off).replace("{name}", toasts.name ?? ""));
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
        if (signInHref) return askToJoin(signInHref);
        start(async () => {
          const result = await upvotePostAction(postId);
          if (!result.ok) return;
          setState({ on: result.on, count: result.count });
          announcePoints();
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
