"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import type { ExtraCopy } from "./plan-view";
import type { ViewUnlock } from "./report-model";

function Points({ points }: { points: string[] }) {
  return (
    <ul className="mt-3 space-y-2">
      {points.map((point) => (
        <li key={point} className="flex items-start gap-2">
          <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {point}
        </li>
      ))}
    </ul>
  );
}

/**
 * What opens the rest of the report. A visitor sees both ways side by side:
 * what a free account gives (this report as it is) and what the free trial or
 * a plan opens (all of it). A free account sees the second one only. Every
 * button leads to the page where that choice is really made (report-model.ts
 * unlockHref).
 */
export function UnlockDialog({ open, onOpenChange, unlock, x, close }: { open: boolean; onOpenChange: (open: boolean) => void; unlock: ViewUnlock; x: ExtraCopy; close: string }) {
  const { account, canTry } = unlock;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={close} className={`p-5 sm:p-6 ${account ? "sm:max-w-2xl" : "sm:max-w-md"}`}>
        <DialogHeader>
          <DialogTitle className="pr-8 text-xl">{x.dialog.title}</DialogTitle>
          <DialogDescription>{unlock.body}</DialogDescription>
        </DialogHeader>
        <div className={account ? "grid gap-3 sm:grid-cols-2" : ""}>
          {/* The one that opens the report comes first on a phone, and second - on the right - beside the free account. */}
          <section className="flex flex-col rounded-xl border-2 border-primary/50 bg-primary/[0.04] p-4 sm:order-2" data-unlock="trial">
            <h3 className="font-semibold">{canTry ? x.dialog.trialTitle : x.dialog.planTitle}</h3>
            <Points points={unlock.trial.points} />
            <div className="mt-auto pt-4">
              <Link prefetch={false} href={unlock.trial.href} className="flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground hover:opacity-90">
                {account && canTry ? x.dialog.trialCta : x.dialog.freeCta}
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </section>
          {account ? (
            <section className="flex flex-col rounded-xl border p-4 sm:order-1" data-unlock="account">
              <h3 className="font-semibold">{x.dialog.accountTitle}</h3>
              <Points points={account.points} />
              <div className="mt-auto pt-4">
                <Link prefetch={false} href={account.href} className="flex items-center justify-center rounded-lg border bg-card px-4 py-2 text-center text-sm font-semibold hover:bg-muted">
                  {x.dialog.accountCta}
                </Link>
              </div>
            </section>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{x.dialog.link}</p>
      </DialogContent>
    </Dialog>
  );
}
