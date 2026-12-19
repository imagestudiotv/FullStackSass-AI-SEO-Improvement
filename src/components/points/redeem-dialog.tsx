"use client";

import { Loader2, PartyPopper } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Locale } from "@/lib/i18n/config";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import type { PointsCopy } from "@/lib/i18n/network-points";
import { redeemAction } from "@/lib/points/actions";
import { REWARDS, type RewardId } from "@/lib/points/config";
import type { PointsSummary } from "@/lib/points/summary";

import styles from "./points.module.css";
import { putPoints } from "./points-store";

/**
 * Spending points on Grow: which website, what it gets, one button. The
 * server decides and spends once (lib/points/redeem.ts); every "no" is a
 * sentence here.
 */
export function RedeemDialog({ reward: id, summary, copy, locale, onClose }: { reward: RewardId; summary: PointsSummary; copy: PointsCopy; locale: Locale; onClose: () => void }) {
  const c = copy.redeem;
  const reward = REWARDS.find((entry) => entry.id === id)!;
  // The list as it was when the dialog opened: after it starts, that website reads "running" here.
  const [sites] = useState(summary.websites);
  const [websiteId, setWebsiteId] = useState(() => (sites.find((site) => site.block === null) ?? sites[0])?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [endsAt, setEndsAt] = useState<string | null>(null);

  const site = sites.find((entry) => entry.id === websiteId) ?? null;
  const day = (iso: string) => formatDate(new Date(iso), locale, { day: "numeric", month: "long", timeZone: "UTC" });
  const say = (key: keyof typeof c.errors) => format(c.errors[key], { domain: site?.domain ?? "", date: day(summary.month.nextOpens) });
  const problem = error ?? (site?.block ? say(site.block) : !summary.month.open[id] ? say("month") : !summary.confirmed ? say("unconfirmed") : null);

  async function start() {
    if (!site || busy) return;
    setBusy(true);
    setError(null);
    const result = await redeemAction(id, site.id).catch(() => ({ ok: false as const, error: "generic" as const, summary: null }));
    setBusy(false);
    putPoints(result.summary);
    if (result.ok) setEndsAt(result.endsAt);
    else setError(say(result.error));
  }

  return (
    <Dialog open onOpenChange={(open) => (open || busy ? null : onClose())}>
      <DialogContent closeLabel={copy.close} overlayClassName={styles.dialogOverlay} className={`${styles.dialog} gap-0 p-6 sm:max-w-md`} data-redeem={endsAt ? "done" : "ask"}>
        {endsAt && site ? (
          <>
            <PartyPopper className={styles.dialogIcon} aria-hidden="true" />
            <DialogTitle className="mt-3 text-xl font-bold tracking-tight">{c.doneTitle}</DialogTitle>
            <DialogDescription className="mt-2 text-[15px] leading-6">{format(c.doneBody, { domain: site.domain, date: day(endsAt) })}</DialogDescription>
            <div className={styles.dialogActions}>
              <a className={styles.main} href={`/dashboard?site=${encodeURIComponent(site.id)}`}>
                {c.openDashboard}
              </a>
            </div>
          </>
        ) : sites.length === 0 ? (
          <>
            <DialogTitle className="pr-8 text-xl font-bold tracking-tight">{copy.rewards.names[id]}</DialogTitle>
            <DialogDescription className="mt-2 text-[15px] leading-6">{c.noWebsite}</DialogDescription>
            <div className={styles.dialogActions}>
              <Link className={styles.main} href="/websites/new">
                {c.addWebsite}
              </Link>
            </div>
          </>
        ) : (
          <>
            <DialogTitle className="pr-8 text-xl font-bold tracking-tight">{format(c.title, { points: formatNumber(reward.points, locale) })}</DialogTitle>
            <DialogDescription className="mt-2 text-[15px] leading-6">{format(c.body, { domain: site?.domain ?? "", days: reward.days })}</DialogDescription>
            {sites.length > 1 ? (
              <label className={styles.which}>
                {c.which}
                <select
                  value={websiteId}
                  onChange={(event) => {
                    setWebsiteId(event.target.value);
                    setError(null);
                  }}
                  disabled={busy}
                >
                  {sites.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.domain}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <p role="alert" className={problem ? styles.problem : undefined}>
              {problem}
            </p>
            <div className={styles.dialogActions}>
              <button type="button" className={styles.main} onClick={() => void start()} disabled={busy || Boolean(site?.block) || !summary.month.open[id] || !summary.confirmed} data-redeem-confirm>
                {busy ? <Loader2 className={styles.spin} aria-hidden="true" /> : null}
                {busy ? c.working : c.confirm}
              </button>
              <button type="button" className={styles.quiet} onClick={onClose} disabled={busy}>
                {c.cancel}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
