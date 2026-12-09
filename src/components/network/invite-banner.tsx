"use client";

import { useEffect, useRef, useState } from "react";

import { INVITE_SHARE_KEYS, inviteShareLinks, type InviteAction } from "@/lib/club/invite-share";
import type { NetworkDec8Copy } from "@/lib/i18n/network-dec8";

import "./invite-banner.css";

/**
 * Explore's top banner, "Invite a business" (Daniel, 2026-12-08: his mockup
 * repget-explore-invite-banner.html, ported 1:1 - markup, words, the
 * dialog's behaviour). For a member with a visible profile the button opens
 * the dialog with their own invitation link (/network/join/<handle>, which
 * records the referral - not ?ref=, the partner program's), Copy link and
 * the five shares; `?invite=1` opens it on arrival, like the mockup. A
 * visitor goes to sign-up; a member without a visible profile to their
 * profile (lib/club/invite-share.ts inviteAction).
 */

const SHARE_LABELS = { linkedin: "LinkedIn", facebook: "Facebook", whatsapp: "WhatsApp", x: "X" } as const;

function InviteIcon() {
  return (
    <svg className="rg-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6m-3-3h6" />
    </svg>
  );
}

function ShareIcon({ name }: { name: (typeof INVITE_SHARE_KEYS)[number] }) {
  if (name === "linkedin") return <>in</>;
  if (name === "facebook") return <span style={{ fontFamily: "Arial", fontSize: 25 }}>f</span>;
  if (name === "whatsapp")
    return (
      <svg className="rg-icon" viewBox="0 0 24 24">
        <path d="M20.5 11.6a8.6 8.6 0 0 1-12.8 7.5L3 20.5l1.4-4.6a8.6 8.6 0 1 1 16.1-4.3Z" />
        <path d="M8 7.5c-1.6 3.2 4.1 8.8 7.3 7.1l1-1.6-2.8-1.2-1.1 1c-1.6-.8-2.6-1.8-3.1-3.2l.8-1.1L9 6.2Z" />
      </svg>
    );
  if (name === "x")
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
        <path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3L12 14.6 5.6 22H2.4l7.3-8.5L1.8 2h6.5l4.4 6.6L18.9 2ZM17.8 20h1.7L7.3 3.9H5.5Z" />
      </svg>
    );
  return (
    <svg className="rg-icon" viewBox="0 0 24 24">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

export function InviteBanner({ action, openHref, copy, footnote }: { action: InviteAction; openHref: string; copy: NetworkDec8Copy["invite"]; footnote: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLAnchorElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState("");
  const link = action.kind === "dialog" ? action.link : "";
  const shares = inviteShareLinks(link, copy.message, copy.subject);
  const open = () => {
    setStatus("");
    setCopied(false);
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  };
  useEffect(() => {
    if (action.kind !== "dialog") return;
    // The mockup: ?invite=1 opens the dialog on arrival.
    if (new URLSearchParams(window.location.search).get("invite") === "1" && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [action.kind]);
  const copyLink = async () => {
    let done = false;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(link);
        done = true;
      }
    } catch {
      done = false;
    }
    if (!done && input.current) {
      input.current.focus();
      input.current.select();
      input.current.setSelectionRange(0, input.current.value.length);
      try {
        done = document.execCommand("copy");
      } catch {
        done = false;
      }
    }
    setCopied(done);
    setStatus(done ? copy.copiedStatus : copy.selectStatus);
  };
  return (
    <>
      <section className="rg-invite-banner" aria-labelledby="rg-banner-title">
        <div className="rg-banner-icon" aria-hidden="true">
          <svg className="rg-icon" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9.5" />
            <path d="m15.9 8.1-2.2 5.6-5.6 2.2 2.2-5.6 5.6-2.2Z" />
          </svg>
        </div>
        <div className="rg-banner-copy">
          <span className="rg-kicker">{copy.kicker}</span>
          <h2 id="rg-banner-title">{copy.title}</h2>
          <p>{copy.body}</p>
        </div>
        {action.kind === "dialog" ? (
          <a
            ref={trigger}
            className="rg-invite-cta"
            id="rg-open-invite"
            href={openHref}
            aria-haspopup="dialog"
            aria-controls="rg-invite-dialog"
            onClick={(event) => {
              event.preventDefault();
              open();
            }}
          >
            <InviteIcon />
            {copy.cta}
          </a>
        ) : (
          <a className="rg-invite-cta" id="rg-open-invite" href={action.href}>
            <InviteIcon />
            {copy.cta}
          </a>
        )}
      </section>
      {action.kind === "dialog" ? (
        <dialog
          ref={dialog}
          className="rg-dialog"
          id="rg-invite-dialog"
          aria-labelledby="rg-dialog-title"
          onClick={(event) => {
            // A click on the backdrop (outside the box) closes it, as in the mockup.
            if (event.target !== dialog.current) return;
            const box = dialog.current.getBoundingClientRect();
            if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.current.close();
          }}
          onClose={() => trigger.current?.focus()}
        >
          <div className="rg-dialog-inner">
            <div className="rg-dialog-head">
              <h2 id="rg-dialog-title">{copy.dialogTitle}</h2>
              <button className="rg-close" id="rg-close" type="button" aria-label={copy.close} onClick={() => dialog.current?.close()}>
                <svg className="rg-icon" viewBox="0 0 24 24">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="rg-hero">
              <InviteIcon />
              <h3>
                {copy.heroLine1}
                <br />
                <span>{copy.heroLine2}</span>
              </h3>
              <p>{copy.heroBody}</p>
            </div>
            <label className="rg-link-label" htmlFor="rg-referral">
              {copy.linkLabel}
            </label>
            <div className="rg-link-row">
              <input ref={input} id="rg-referral" readOnly spellCheck={false} aria-describedby="rg-copy-status" value={link} />
              <button className="rg-copy" id="rg-copy" type="button" onClick={copyLink}>
                <svg className="rg-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="8" y="8" width="12" height="12" rx="2" />
                  <path d="M16 4H6a2 2 0 0 0-2 2v10" />
                </svg>
                <span>{copied ? copy.copied : copy.copy}</span>
              </button>
            </div>
            <p className="rg-status" id="rg-copy-status" role="status" aria-live="polite">
              {status}
            </p>
            <p className="rg-share-label">{copy.shareLabel}</p>
            <div className="rg-shares">
              {INVITE_SHARE_KEYS.map((key) => (
                <a key={key} className={`rg-share ${key}`} data-share={key} href={shares[key]} {...(key === "email" ? {} : { target: "_blank", rel: "noopener noreferrer" })}>
                  <span className="rg-social-icon" aria-hidden="true">
                    <ShareIcon name={key} />
                  </span>
                  {key === "email" ? copy.email : SHARE_LABELS[key]}
                </a>
              ))}
            </div>
            <p className="rg-footnote">{footnote}</p>
          </div>
        </dialog>
      ) : null}
    </>
  );
}
