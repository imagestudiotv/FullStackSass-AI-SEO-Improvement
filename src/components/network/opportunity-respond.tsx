"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";

import { MESSAGE_MAX } from "@/lib/club/config";
import { messagesPath } from "@/lib/club/links";
import { respondToOpportunityAction, setOpportunityStatusAction } from "@/lib/club/opportunity-actions";
import { PRO_PATH } from "@/lib/club/pay-config";
import { messageTargetAction, type MessageTarget } from "@/lib/club/profile-actions";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { format } from "@/lib/i18n/format";
import { MESSAGE_MODAL_COPY } from "@/lib/i18n/network-message";

import { Icon } from "./icon";
import { Modal } from "./modal";
import { showToast } from "./profile-toast";
import { askToJoin } from "./shell-events";

/**
 * "I'm interested" on an opportunity (16 Dec 2026 design
 * opp-response-dialog): the opportunity again, "Introduce yourself" and the
 * message, which goes to its author's inbox with the opportunity attached,
 * under the Network's daily message limit (lib/club/opportunities.ts). A
 * visitor can write and copy the text, and joins to send it. `trigger`:
 * the button's own words ("View & respond" in Search Network).
 */
export function RespondButton({ postId, author, signIn, locale, trigger, children }: { postId: string; author: { handle: string; name: string }; /** Null when signed in. */ signIn: string | null; locale: Locale; trigger?: string; /** The opportunity as the dialog shows it, without buttons. */ children: ReactNode }) {
  const copy = DEC17_OPPORTUNITIES_COPY[locale];
  const words = MESSAGE_MODAL_COPY[locale];
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [target, setTarget] = useState<MessageTarget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  // Focus goes into the dialog, and back to the button when it closes.
  useEffect(() => {
    if (!open) return;
    const button = opener.current;
    field.current?.focus({ preventScroll: true });
    return () => button?.focus({ preventScroll: true });
  }, [open]);

  const show = () => {
    setError(null);
    setOpen(true);
    if (signIn) return;
    start(async () => {
      const result = await messageTargetAction(author.handle).catch(() => null);
      if (result?.ok) setTarget(result.target);
      else setError(words.errors.recipient);
    });
  };

  const quota = target?.state === "ready" ? target.quota : null;
  const used = quota ? quota.remaining <= 0 : false;
  const wrote = text.trim().length > 0;
  const ask = () => {
    setError(copy.respond.writeFirst);
    field.current?.focus();
  };

  const copyText = async () => {
    if (!wrote) return ask();
    try {
      await navigator.clipboard.writeText(text.trim());
      showToast(copy.respond.copied);
    } catch {
      field.current?.select();
      showToast(copy.respond.copyFailed, "error");
    }
  };

  const send = () => {
    if (!wrote) return ask();
    setError(null);
    start(async () => {
      const result = await respondToOpportunityAction({ postId, body: text }).catch(() => null);
      if (result?.ok) {
        setText("");
        setSent(true);
        setOpen(false);
        showToast(format(copy.respond.sent, { name: author.name }));
        return;
      }
      if (result?.error === "signin") {
        router.push("/sign-in");
        return;
      }
      if (result?.quota && target?.state === "ready") setTarget({ ...target, quota: result.quota });
      setError(result?.error === "closed" ? copy.respond.isClosed : result?.error === "not_found" ? copy.respond.isGone : ((words.errors as Record<string, string>)[result?.error ?? ""] ?? words.errors.generic));
    });
  };

  return (
    <>
      <button ref={opener} type="button" className={trigger ? "btn n17-dark" : "btn primary"} onClick={show}>
        {trigger ?? copy.card.interested} {trigger ? null : <Icon name="arrow" className="sm" />}
      </button>
      {sent ? (
        <Link className="btn" href={messagesPath(author.handle)}>
          <Icon name="check" className="sm" /> {words.openConversation}
        </Link>
      ) : null}
      {open ? (
        <Modal title={copy.respond.title} closeLabel={words.close} onClose={() => setOpen(false)}>
          <div className="n17-respond">
            {children}
            <h3>{copy.respond.heading}</h3>
            <p className="sub">{format(copy.respond.text, { name: author.name })}</p>
            {target?.state === "no_profile" ? (
              <div className="stack">
                <p className="sub">{words.noProfile}</p>
                <Link className="btn primary" href="/websites/new">
                  <Icon name="plus" /> {words.addWebsite}
                </Link>
              </div>
            ) : (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (signIn) {
                    setOpen(false);
                    askToJoin(signIn);
                  } else send();
                }}
              >
                <div className="field">
                  <label htmlFor={`${id}-message`}>{copy.respond.label}</label>
                  <textarea
                    ref={field}
                    id={`${id}-message`}
                    value={text}
                    maxLength={MESSAGE_MAX}
                    placeholder={copy.respond.placeholder}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                    onChange={(event) => {
                      setText(event.target.value);
                      setError(null);
                    }}
                  />
                </div>
                {error ? (
                  <p className="rgn-error" id={`${id}-error`} role="alert">
                    {error}
                  </p>
                ) : null}
                {quota ? (
                  <p className="muted small">
                    {format(words.quota, { remaining: quota.remaining, limit: quota.limit })} · {words.resets}
                  </p>
                ) : null}
                {used ? (
                  <p className="muted small">
                    {words.limitReached}{" "}
                    {quota?.paid ? null : (
                      <a className="textlink" href={PRO_PATH}>
                        {words.upgrade}
                      </a>
                    )}
                  </p>
                ) : null}
                <div className="form-footer">
                  <button type="button" className="btn" onClick={() => void copyText()}>
                    <Icon name="copy" /> {copy.respond.copy}
                  </button>
                  {signIn ? (
                    <button type="submit" className="btn n17-dark">
                      {copy.respond.join} <Icon name="arrow" className="sm" />
                    </button>
                  ) : (
                    <button type="submit" className="btn n17-dark" disabled={pending || used || target?.state !== "ready"}>
                      <Icon name="send" /> {copy.respond.send}
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        </Modal>
      ) : null}
    </>
  );
}

/** The author closes their opportunity, or opens it again. */
export function OpportunityStatusButton({ postId, closed, locale }: { postId: string; closed: boolean; locale: Locale }) {
  const copy = DEC17_OPPORTUNITIES_COPY[locale].card;
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className="btn"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await setOpportunityStatusAction(postId, closed ? "open" : "closed").catch(() => null);
          if (!result?.ok) {
            showToast(copy.failed, "error");
            return;
          }
          showToast(closed ? copy.reopenedToast : copy.closedToast);
          router.refresh();
        })
      }
    >
      <Icon name={closed ? "check" : "lock"} className="sm" /> {closed ? copy.reopen : copy.close}
    </button>
  );
}
