"use client";

import { useState, useTransition } from "react";

import { cancelRenewalAction } from "@/lib/club/pay-actions";

import { Modal } from "../modal";
import { PayIcon } from "./pay-icon";

/** "Cancel renewal" for a card subscription (Pro, yearly dofollow): it runs to the end of the period paid. */
export function CancelRenewalButton({ membershipId, label, done, failed }: { membershipId: string; label: string; done: string; failed: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  if (state === "done") return <p className="small green">{done}</p>;
  return (
    <>
      <button
        type="button"
        className="btn sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await cancelRenewalAction(membershipId);
            setState(result.ok ? "done" : "failed");
          })
        }
      >
        {label}
      </button>
      {state === "failed" ? <p className="rgn-error">{failed}</p> : null}
    </>
  );
}

/**
 * The Free card's "Switch to Free" for a Pro member whose card subscription
 * renews (design downgrade -> confirmModal "Switch to Network Free?"): the
 * confirm runs the same cancel-renewal, so Pro ends with the period paid.
 */
export function SwitchToFreeButton({
  membershipId,
  copy,
}: {
  membershipId: string;
  copy: { label: string; title: string; body: string; cancel: string; close: string; done: string; failed: string };
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  if (state === "done") return <p className="small green">{copy.done}</p>;
  return (
    <>
      <button type="button" className="btn full" onClick={() => setOpen(true)}>
        {copy.label}
      </button>
      {open ? (
        <Modal title={copy.title} size="narrow" closeLabel={copy.close} onClose={() => setOpen(false)}>
          <p className="sub">{copy.body}</p>
          {state === "failed" ? <p className="rgn-error">{copy.failed}</p> : null}
          <div className="form-footer">
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              {copy.cancel}
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const result = await cancelRenewalAction(membershipId);
                  setState(result.ok ? "done" : "failed");
                  if (result.ok) setOpen(false);
                })
              }
            >
              <PayIcon name="check" /> {copy.label}
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
