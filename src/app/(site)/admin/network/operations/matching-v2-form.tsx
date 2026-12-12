"use client";

import { Loader2, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recomputeProfiles, saveMatchingV2Settings } from "@/lib/backlinks/v2/admin-actions";

/**
 * Backlink matching v2's controls on the Operations page: the switch with its
 * monthly cap per host (confirmed, with a reason for the audit log), and
 * "Recompute profiles". Nothing runs on render.
 */

const reasonOk = (reason: string) => reason.trim().length >= 3;

export function MatchingV2Form({ enabled, cap, maxCap }: { enabled: boolean; cap: number; maxCap: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState(enabled);
  const [capValue, setCapValue] = useState(String(cap));
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const capNumber = Number(capValue);
  const capOk = Number.isInteger(capNumber) && capNumber >= 1 && capNumber <= maxCap;

  const openWith = (value: boolean) => {
    setNext(value);
    setCapValue(String(cap));
    setReason("");
    setOpen(true);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Dialog open={open} onOpenChange={(value) => !pending && setOpen(value)}>
        <DialogTrigger asChild>
          <Button type="button" size="lg" variant={enabled ? "outline" : "default"} onClick={() => openWith(!enabled)}>
            {enabled ? <ShieldOff aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
            {enabled ? "Turn off matching v2…" : "Turn on matching v2…"}
          </Button>
        </DialogTrigger>
        <Button type="button" size="lg" variant="outline" onClick={() => openWith(enabled)} disabled={pending}>
          Change cap…
        </Button>
        <DialogContent className="sm:max-w-lg" showCloseButton={!pending}>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!reasonOk(reason) || !capOk) return;
              start(async () => {
                const result = await saveMatchingV2Settings({ enabled: next, cap: capNumber, reason });
                if (!result.ok) return void toast.error(result.error);
                toast.success(`Backlink matching v2: ${next ? "on" : "off"}, cap ${capNumber}`);
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <DialogHeader>
              <DialogTitle>{next === enabled ? "Change the monthly cap?" : next ? "Turn on backlink matching v2?" : "Turn off backlink matching v2?"}</DialogTitle>
              <DialogDescription>
                {next
                  ? "The review page ranks partner websites by match score, with one-click Place link; customers see each link's status with dates; the weekly profile and monthly re-check jobs run. Recompute profiles first, so every website has one."
                  : "The review page lists partner websites alphabetically again, customers see their links as before, and the v2 jobs stop on their schedule. Nothing already placed changes."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="v2-cap">Monthly cap per host (partner links)</Label>
              <Input
                id="v2-cap"
                type="number"
                min={1}
                max={maxCap}
                step={1}
                value={capValue}
                onChange={(e) => setCapValue(e.target.value)}
                className="w-32 tabular-nums"
                aria-invalid={!capOk || undefined}
                disabled={pending}
              />
              <p className="text-xs text-muted-foreground">How many partner links one website may give per calendar month under v2 (1-{maxCap}).</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="v2-reason">Reason (kept in the audit log)</Label>
              <Input id="v2-reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={3} maxLength={300} autoComplete="off" disabled={pending} />
              <p className="text-xs text-muted-foreground">At least 3 characters. Recorded against your name.</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || !reasonOk(reason) || !capOk}>
                {pending ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <RecomputeButton />
    </div>
  );
}

function RecomputeButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="lg"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await recomputeProfiles();
          if (!result.ok) return void toast.error(result.error);
          toast.success("Profiles are being recomputed in the background");
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
      Recompute profiles
    </Button>
  );
}

/** One website's profile, recomputed now (review page). */
export function RecomputeOneButton({ websiteId }: { websiteId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await recomputeProfiles({ websiteId });
          if (!result.ok) return void toast.error(result.error);
          toast.success("Profile recomputed");
          router.refresh();
        })
      }
    >
      {pending ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
      Recompute profile
    </Button>
  );
}
