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
 * What opens the rest of the report: the free trial or a plan. (Beside it a
 * visitor used to see a free account's share; the Free plan is closed for new
 * customers, Daniel, 2026-12-20.) The button leads to the page where that
 * choice is really made (report-model.ts unlockHref).
 */
export function UnlockDialog({ open, onOpenChange, unlock, x, close }: { open: boolean; onOpenChange: (open: boolean) => void; unlock: ViewUnlock; x: ExtraCopy; close: string }) {
  const { visitor, canTry } = unlock;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={close} className="p-5 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle className="pr-8 text-xl">{x.dialog.title}</DialogTitle>
          <DialogDescription>{unlock.body}</DialogDescription>
        </DialogHeader>
        <section className="flex flex-col rounded-xl border-2 border-primary/50 bg-primary/[0.04] p-4" data-unlock="trial">
          <h3 className="font-semibold">{canTry ? x.dialog.trialTitle : x.dialog.planTitle}</h3>
          <Points points={unlock.trial.points} />
          <div className="mt-auto pt-4">
            <Link prefetch={false} href={unlock.trial.href} className="flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-center text-sm font-semibold text-primary-foreground hover:opacity-90">
              {visitor && canTry ? x.dialog.trialCta : x.dialog.freeCta}
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
        <p className="text-xs text-muted-foreground">{x.dialog.link}</p>
      </DialogContent>
    </Dialog>
  );
}
