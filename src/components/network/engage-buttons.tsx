"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";

import { challengeAction, claimRewardAction, markNotificationsReadAction, toggleSaveAction } from "@/lib/club/engage-actions";

import { EngageIcon, type EngageIconName } from "./engage-icon";
import { askToJoin } from "./shell-events";

/**
 * The engagement wave's small buttons that act (lib/club/engage-actions.ts).
 * Signed out, each leads to sign-in and back; the server decides everything
 * again.
 */

function go(href: string) {
  window.location.assign(href);
}

/** "Claim reward" on a ready milestone (design claim-network-reward). */
export function ClaimButton({ milestone, profileId, label, doneLabel, errors }: { milestone: string; profileId: string; label: string; doneLabel: string; errors: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ done: boolean; error: string | null }>({ done: false, error: null });
  if (state.done) {
    return (
      <span className="reward-claimed">
        <EngageIcon name="checkcircle" className="sm" /> {doneLabel}
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        className="btn primary sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await claimRewardAction(milestone, profileId);
            if (result.ok) {
              setState({ done: true, error: null });
              router.refresh();
            } else setState({ done: false, error: errors[result.error] ?? errors.generic ?? null });
          })
        }
      >
        <EngageIcon name="gift" className="sm" /> {label}
      </button>
      {state.error ? (
        <span className="rgn-error small" role="alert">
          {state.error}
        </span>
      ) : null}
    </>
  );
}

/** Join / Mark complete on a challenge card. */
export function ChallengeButton({ challengeId, profileId, complete, label, icon, errors }: { challengeId: string; profileId: string; complete: boolean; label: string; icon: EngageIconName; errors: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await challengeAction(challengeId, complete, profileId);
            if (result.ok) router.refresh();
            else setError(errors[result.error] ?? errors.generic ?? null);
          })
        }
      >
        <EngageIcon name={icon} /> {label}
      </button>
      {error ? (
        <span className="rgn-error small" role="alert">
          {error}
        </span>
      ) : null}
    </>
  );
}

/** "Mark all as read" (design mark-all). */
export function MarkAllReadButton({ label }: { label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await markNotificationsReadAction(null);
          router.refresh();
        })
      }
    >
      <EngageIcon name="check" /> {label}
    </button>
  );
}

/** Tells the server a notification was opened; sent with the page leaving, so it uses sendBeacon (keepalive fetch where there is none). */
export function markNotificationOpened(id: string): void {
  const body = JSON.stringify({ id });
  try {
    if (typeof navigator.sendBeacon === "function" && navigator.sendBeacon(NOTIFICATION_READ_URL, new Blob([body], { type: "application/json" }))) return;
  } catch {
    // Fall through to fetch.
  }
  void fetch(NOTIFICATION_READ_URL, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true, credentials: "same-origin" }).catch(() => null);
}

const NOTIFICATION_READ_URL = "/api/network/notifications/read";

/**
 * One notification row (Daniel, 12 Dec 2026: rows did not open): a real
 * link to what it is about, so a click, Enter, a middle-click or "open in
 * new tab" all work; opening an unread one marks it read on the way
 * (markNotificationOpened). A plain <a>: the target is often outside the
 * app's layout (/post/<id>, /@handle), where the browser loads the page.
 */
export function NotificationLink({ id, href, unread, children }: { id: string; href: string; unread: boolean; children: ReactNode }) {
  const [read, setRead] = useState(!unread);
  const opened = () => {
    if (read) return;
    setRead(true);
    markNotificationOpened(id);
  };
  return (
    <a
      className={`notification-row ${read ? "" : "unread"}`.trim()}
      href={href}
      onClick={opened}
      onAuxClick={(event) => {
        if (event.button === 1) opened();
      }}
    >
      {children}
    </a>
  );
}

/** The bookmark on a post or a profile (design save). */
export function SaveButton({
  targetType,
  targetId,
  initialOn,
  labels,
  signInHref,
  className = "post-action",
}: {
  targetType: "post" | "profile";
  targetId: string;
  initialOn: boolean;
  labels: { save: string; saved: string };
  signInHref: string | null;
  className?: string;
}) {
  const [on, setOn] = useState(initialOn);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={`${className} ${on ? "active" : ""}`.trim()}
      aria-pressed={on}
      title={on ? labels.saved : labels.save}
      disabled={pending}
      onClick={() => {
        if (signInHref) return askToJoin(signInHref);
        start(async () => {
          const result = await toggleSaveAction(targetType, targetId);
          if (result.ok) setOn(result.on);
          else if (result.error === "signin") go("/sign-in");
        });
      }}
    >
      <EngageIcon name="bookmark" /> <span className="label-hide">{on ? labels.saved : labels.save}</span>
    </button>
  );
}

/** A read-only field with a copy button (invite link, verification code). */
export function CopyField({ value, display, label, copyLabel, copiedLabel, multiline = false }: { value: string; display?: string; label: string; copyLabel: string; copiedLabel: string; multiline?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      window.prompt(label, value);
    }
  };
  if (multiline) {
    return (
      <>
        <div className="codebox" aria-label={label}>
          {display ?? value}
        </div>
        <div className="row" style={{ marginTop: 13 }}>
          <button type="button" className="btn sm" onClick={copy}>
            <EngageIcon name="copy" className="sm" /> {copied ? copiedLabel : copyLabel}
          </button>
        </div>
      </>
    );
  }
  return (
    <div className="invite-link-row">
      <input aria-label={label} value={value} readOnly onFocus={(event) => event.currentTarget.select()} />
      <button type="button" className="btn invite-copy" title={copied ? copiedLabel : copyLabel} aria-label={copied ? copiedLabel : copyLabel} onClick={copy}>
        <EngageIcon name={copied ? "check" : "copy"} />
      </button>
    </div>
  );
}
