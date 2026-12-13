"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dismissReplacementAction } from "@/lib/backlinks/v2/admin-actions";

/** "No replacement needed" for one queued replacement, with the reason the audit log requires. */
export function DismissReplacementButton({ placementId, domain }: { placementId: string; domain: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const id = `dismiss-${placementId}`;
  const ok = reason.trim().length >= 3;

  return (
    <Dialog open={open} onOpenChange={(value) => !pending && setOpen(value)}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="ghost">
          No replacement needed…
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md" showCloseButton={!pending}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!ok) return;
            start(async () => {
              const result = await dismissReplacementAction({ placementId, reason });
              if (!result.ok) return void toast.error(result.error);
              toast.success("Replacement dismissed");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>No replacement for {domain}?</DialogTitle>
            <DialogDescription>
              The link stays marked removed for the customer and leaves this list. Nothing is refunded here.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={id}>Reason (kept in the audit log)</Label>
            <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={300} autoComplete="off" disabled={pending} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !ok}>
              {pending ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
              Dismiss
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
