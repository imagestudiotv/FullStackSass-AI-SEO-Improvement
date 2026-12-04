"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cancelClubPromotion, grantClubPromoCredits, setClubRequestStatus } from "@/lib/admin/growth-club-pay";
import type { RequestStatus } from "@/lib/club/pay-config";

/** Admin -> Growth Club, the paid side's buttons (lib/admin/growth-club-pay.ts). */

const FAILED = "The server did not finish this. Try again.";

export function RequestStatusControl({ purchaseId, status, note }: { purchaseId: string; status: RequestStatus; note: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState<RequestStatus>(status);
  const [text, setText] = useState(note);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className="h-8 rounded-md border bg-background px-2 text-sm" value={value} onChange={(event) => setValue(event.target.value as RequestStatus)} aria-label="Request status">
        <option value="new">New</option>
        <option value="in_progress">In progress</option>
        <option value="done">Done</option>
        <option value="declined">Declined</option>
      </select>
      <Input className="h-8 w-56" value={text} onChange={(event) => setText(event.target.value)} placeholder="Note (optional)" aria-label="Note" />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await setClubRequestStatus(purchaseId, value, text).catch(() => null);
            if (!result?.ok) toast.error(result && !result.ok ? result.error : FAILED);
            else toast.success("Saved");
            router.refresh();
          })
        }
      >
        Save
      </Button>
    </div>
  );
}

export function CancelPromotionButton({ promotionId }: { promotionId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("Stop this promotion now? Nothing is refunded automatically.")) return;
        start(async () => {
          const result = await cancelClubPromotion(promotionId).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : FAILED);
          router.refresh();
        });
      }}
    >
      Stop
    </Button>
  );
}

export function GrantCreditsForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("5");
  const [reason, setReason] = useState("");
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        start(async () => {
          const result = await grantClubPromoCredits(handle, Number(amount), reason).catch(() => null);
          if (!result?.ok) toast.error(result && !result.ok ? result.error : FAILED);
          else {
            toast.success(`Granted. Balance: ${result.data.balance}`);
            setHandle("");
            setReason("");
          }
          router.refresh();
        });
      }}
    >
      <Input className="h-8 w-40" value={handle} onChange={(event) => setHandle(event.target.value)} placeholder="@handle" aria-label="Profile handle" required />
      <Input className="h-8 w-20" type="number" min={1} max={1000} value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="Credits" required />
      <Input className="h-8 w-64" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason (shown to the member)" aria-label="Reason" />
      <Button type="submit" size="sm" disabled={pending}>
        Grant promo credits
      </Button>
    </form>
  );
}
