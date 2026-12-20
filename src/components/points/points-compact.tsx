"use client";

import { ChevronRight, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";

import type { Locale } from "@/lib/i18n/config";
import { formatNumber, plural } from "@/lib/i18n/format";
import type { PointsCopy } from "@/lib/i18n/network-points";
import { cn } from "@/lib/utils";

import styles from "./points.module.css";
import { nextReward, PointsPanel, Trail, type PointsLinks } from "./points-panel";
import { usePoints } from "./points-store";

/**
 * The points at a glance (docs/points.md): one slim card over the feed, and
 * on a phone's dashboard, with the number and the gecko's place on the trail.
 * It opens the whole box: a sheet on a phone, a window beside a mouse.
 */
export function PointsCompact({ copy, locale, links }: { copy: PointsCopy; locale: Locale; links: PointsLinks }) {
  const { summary, status } = usePoints();
  const [open, setOpen] = useState(false);
  // The card's own height from the start, so the feed does not jump when the number arrives.
  if (!summary) return status === "loading" ? <div className={styles.compactWaiting} aria-hidden="true" /> : null;
  const [before, after] = plural(copy.count, summary.balance, {}).split(String(summary.balance));
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={styles.compact} data-points-compact>
        <span className={styles.compactCount}>
          {before}
          <strong>{formatNumber(summary.balance, locale)}</strong>
          {after}
        </span>
        <Trail balance={summary.balance} small />
        <ChevronRight aria-hidden="true" />
        <span className={styles.compactNext}>{nextReward(summary.balance, copy, locale)}</span>
        <span className="sr-only">{copy.open}</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.sheetOverlay} />
        <Dialog.Content className={cn(styles.sheet, "rounded-t-[20px]")} aria-describedby={undefined} data-points-sheet>
          <div className={styles.sheetHead}>
            <Dialog.Title>{copy.title}</Dialog.Title>
            <Dialog.Close aria-label={copy.close}>
              <X aria-hidden="true" />
            </Dialog.Close>
          </div>
          <PointsPanel copy={copy} locale={locale} links={links} heading={false} onLeave={() => setOpen(false)} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
