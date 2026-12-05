"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { sendMessageAction } from "@/lib/club/actions";
import { MESSAGE_MAX } from "@/lib/club/config";
import { messagesPath } from "@/lib/club/links";
import { PRO_PATH } from "@/lib/club/pay-config";
import { messageTargetAction, type MessageTarget } from "@/lib/club/profile-actions";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { MESSAGE_MODAL_COPY } from "@/lib/i18n/network-message";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { Modal } from "./modal";
import { showToast } from "./profile-toast";
import { askToJoin } from "./shell-events";

/**
 * "Message" in place (the design's contactModal + messageQuotaMarkup): a
 * button that opens a modal with today's quota ("{n} of {limit} messages
 * left today"), "Your message" and "Send message", or the limit-reached
 * state with "Upgrade for 30 messages per day". It loads who it sends as
 * and the quota itself (lib/club/profile-actions.ts messageTargetAction);
 * signed out it leads to sign-in and back. Used on profiles, Explore cards
 * and post cards.
 */
export function MessageButton({ handle, name, logoUrl, locale, className = "post-message", label }: { handle: string; name: string; logoUrl: string | null; locale: Locale; className?: string; label?: string }) {
  const copy = MESSAGE_MODAL_COPY[locale];
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<MessageTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();

  const openModal = () =>
    start(async () => {
      setError(null);
      const result = await messageTargetAction(handle).catch(() => null);
      if (!result?.ok) {
        setTarget(null);
        setError(copy.errors.recipient);
        setOpen(true);
        return;
      }
      if (result.target.state === "signin") {
        askToJoin(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        return;
      }
      if (result.target.state === "own") {
        showToast(copy.own, "error");
        return;
      }
      setTarget(result.target);
      setOpen(true);
    });

  const send = () =>
    start(async () => {
      if (target?.state !== "ready") return;
      setError(null);
      const result = await sendMessageAction({ toProfileId: target.toProfileId, body: text, asProfileId: target.fromProfileId }).catch(() => null);
      if (result?.ok) {
        setText("");
        setOpen(false);
        setTarget({ ...target, quota: result.quota });
        showToast(copy.sent);
        return;
      }
      if (result && !result.ok && result.quota) setTarget({ ...target, quota: result.quota });
      setError(result && !result.ok ? ((copy.errors as Record<string, string>)[result.error] ?? copy.errors.generic) : copy.errors.generic);
    });

  const quota = target?.state === "ready" ? target.quota : null;
  // The plan by name, as on the messages page ("Pro plan", "Grow plan"); else Free / Paid.
  const plan = target?.state === "ready" ? target.plan : null;
  const planName = plan?.kind === "pro" ? "Pro" : plan?.kind === "plan" ? plan.name : null;
  const empty = quota ? quota.remaining <= 0 : false;
  return (
    <>
      <button type="button" className={className} onClick={openModal} disabled={pending && !open} title={format(copy.title, { name })} aria-label={format(copy.title, { name })}>
        <Icon name={className.includes("post-message") ? "messages" : "message"} />
        <span>{label ?? copy.message}</span>
      </button>
      {open ? (
        <Modal title={format(copy.title, { name })} closeLabel={copy.close} onClose={() => setOpen(false)}>
          <div className="row" style={{ marginBottom: 14 }}>
            <Avatar name={name} handle={handle} logoUrl={logoUrl} />
            <div>
              <b>{name}</b>
              <div className="muted small">@{handle}</div>
            </div>
          </div>
          {target?.state === "no_profile" ? (
            <div className="stack">
              <p className="sub">{copy.noProfile}</p>
              <Link className="btn primary" href="/websites/new">
                <Icon name="plus" /> {copy.addWebsite}
              </Link>
            </div>
          ) : quota ? (
            <>
              <div className={`message-quota ${empty ? "quota-empty" : ""}`}>
                <div className="row between">
                  <b>
                    <Icon name="messages" className="sm" /> {format(copy.quota, { remaining: quota.remaining, limit: quota.limit })}
                  </b>
                  <span>{planName ? format(copy.planFormat, { plan: planName }) : quota.paid ? copy.paidPlan : copy.freePlan}</span>
                </div>
                <div className="quota-track">
                  <span style={{ width: `${Math.min(100, (quota.used / Math.max(1, quota.limit)) * 100)}%` }} />
                </div>
                <div className="row between">
                  <small>{copy.resets}</small>
                  {quota.paid ? null : (
                    <a className="textlink" href={PRO_PATH}>
                      {copy.getMore}
                    </a>
                  )}
                </div>
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  send();
                }}
              >
                <div className="field">
                  <label htmlFor={`message-${handle}`}>{copy.label} *</label>
                  <textarea
                    id={`message-${handle}`}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    required
                    maxLength={MESSAGE_MAX}
                    placeholder={copy.placeholder}
                    disabled={empty}
                  />
                </div>
                {error ? (
                  <p className="rgn-error" role="alert">
                    {error}
                  </p>
                ) : null}
                {empty ? (
                  <>
                    <p className="muted small">{copy.limitReached}</p>
                    {quota.paid ? null : (
                      <a className="btn primary full" href={PRO_PATH}>
                        {copy.upgrade}
                      </a>
                    )}
                  </>
                ) : (
                  <div className="form-footer">
                    <a className="btn ghost" href={messagesPath(handle)}>
                      {copy.openConversation}
                    </a>
                    <button type="submit" className="btn primary" disabled={pending || !text.trim()}>
                      <Icon name="send" /> {copy.send}
                    </button>
                  </div>
                )}
              </form>
            </>
          ) : error ? (
            <p className="rgn-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="muted small">{copy.loading}</p>
          )}
        </Modal>
      ) : null}
    </>
  );
}
