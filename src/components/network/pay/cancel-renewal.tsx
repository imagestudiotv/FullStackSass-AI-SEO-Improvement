"use client";

import { useState, useTransition } from "react";

import { cancelRenewalAction } from "@/lib/club/pay-actions";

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
