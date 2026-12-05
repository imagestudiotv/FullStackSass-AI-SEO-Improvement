"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { reportMessageAction, sendMessageAction } from "@/lib/club/actions";
import { MESSAGE_MAX } from "@/lib/club/config";
import type { Quota } from "@/lib/club/messages";

import { Icon } from "./icon";
import { openNetworkModal } from "./shell-events";

export type MessageCopy = {
  quota: string;
  freePlan: string;
  paidPlan: string;
  resets: string;
  getMore: string;
  write: string;
  limitReached: string;
  send: string;
  limitMessage: string;
  errors: Record<string, string>;
};

function fill(template: string, values: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** The design's daily quota box (.message-quota) and message form (.chat-form). */
export function MessageForm({
  toProfileId,
  asProfileId,
  initialQuota,
  copy,
  upgradeHref,
  planLabel,
}: {
  toProfileId: string;
  asProfileId: string;
  initialQuota: Quota;
  copy: MessageCopy;
  upgradeHref: string;
  /** "{plan} plan" (design messageQuotaMarkup: Free / Pro / the RepGet plan); without it, Free / Paid. */
  planLabel?: string;
}) {
  const router = useRouter();
  const [quota, setQuota] = useState(initialQuota);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const empty = quota.remaining <= 0;
  return (
    <>
      <div className={`message-quota ${empty ? "quota-empty" : ""}`}>
        <div className="row between">
          <b>
            <Icon name="messages" className="sm" /> {fill(copy.quota, { remaining: quota.remaining, limit: quota.limit })}
          </b>
          <span>{planLabel ?? (quota.paid ? copy.paidPlan : copy.freePlan)}</span>
        </div>
        <div className="quota-track">
          <span style={{ width: `${Math.min(100, (quota.used / Math.max(1, quota.limit)) * 100)}%` }} />
        </div>
        <div className="row between">
          <small>{copy.resets}</small>
          {quota.paid ? null : (
            <a
              className="textlink"
              href={upgradeHref}
              onClick={(event) => {
                // Design: "Get 30/day" opens the Network Pro offer in place (shell-modals.tsx); the href is the fallback.
                event.preventDefault();
                openNetworkModal("pro");
              }}
            >
              {copy.getMore}
            </a>
          )}
        </div>
        {empty ? <p className="rgn-error">{fill(copy.limitMessage, { limit: quota.limit })}</p> : null}
      </div>
      {error ? (
        <p className="rgn-error" role="alert" style={{ padding: "0 16px" }}>
          {error}
        </p>
      ) : null}
      <form
        className="chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          setError(null);
          start(async () => {
            const result = await sendMessageAction({ toProfileId, body: text, asProfileId });
            if (result.ok) {
              setQuota(result.quota);
              setText("");
              router.refresh();
              return;
            }
            if (result.quota) setQuota(result.quota);
            setError(result.error === "limit" ? fill(copy.limitMessage, { limit: quota.limit }) : (copy.errors[result.error] ?? copy.errors.generic));
          });
        }}
      >
        <input name="text" value={text} onChange={(event) => setText(event.target.value)} placeholder={empty ? copy.limitReached : copy.write} required maxLength={MESSAGE_MAX} disabled={empty} aria-label={copy.write} />
        <button type="submit" className="btn primary" disabled={empty || pending || !text.trim()}>
          <Icon name="send" /> {copy.send}
        </button>
      </form>
    </>
  );
}

/** "Report" under a received message. */
export function ReportMessageButton({ messageId, label, doneLabel, reported }: { messageId: string; label: string; doneLabel: string; reported: boolean }) {
  const [done, setDone] = useState(reported);
  const [pending, start] = useTransition();
  if (done) return <span className="muted small">{doneLabel}</span>;
  return (
    <button
      type="button"
      className="textlink small"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await reportMessageAction(messageId);
          if (result.ok) setDone(true);
        })
      }
    >
      <Icon name="flag" className="sm" /> {label}
    </button>
  );
}
