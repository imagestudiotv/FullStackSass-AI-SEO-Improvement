"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { Locale } from "@/lib/i18n/config";
import { countForm, type Dec12S2Copy } from "@/lib/i18n/dec12-s2";
import { format } from "@/lib/i18n/format";

import { UpgradeLink } from "./upgrade-link";
import styles from "./unlock-dialog.module.css";

/**
 * The upgrade dialog of Daniel's Planned Articles design (12 Dec 2026,
 * repget-planned-articles-v3.html openUpgrade()): "Your next article is
 * waiting", the locked topic that was pressed (or how many topics are
 * planned), three benefits, "Unlock more articles" to the plans and "Maybe
 * later". A bottom sheet on phones. Esc and the backdrop close it, Tab stays
 * inside it, and focus goes back to what opened it.
 *
 * Rendered into document.body: the app's top bar blurs its background, which
 * would otherwise make it the dialog's frame instead of the screen.
 */

export type UnlockTopic = { title: string; /** Already in the reader's language: "Friday 18 December". */ date: string | null };

/** The design's line icons (the same paths as the mockup's sprite). */
export function LineIcon({ name, className }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

const PATHS = {
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
    </>
  ),
  file: <path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h7" />,
  cal: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2" />
    </>
  ),
  circlecheck: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  bolt: <path d="m13 2-9 12h7l-1 8 10-12h-7z" />,
} satisfies Record<string, ReactNode>;

const subscribeNothing = () => () => {};

export function UnlockDialog({
  open,
  onClose,
  copy,
  websiteId,
  slots,
  topic,
  lockedCount,
  source,
  locale,
}: {
  open: boolean;
  onClose: () => void;
  copy: Dec12S2Copy["dialog"];
  websiteId: string;
  /** The free publishing slots: 3. */
  slots: number;
  /** The locked topic that was pressed; null for the general offer ("N additional article topics"). */
  topic: UnlockTopic | null;
  lockedCount: number;
  /** For the launch dashboard's upgrade clicks (Admin -> Free plan). */
  source: string;
  /** For "1 additional article topic" against "2 ... topics". */
  locale: Locale;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  // In the browser only: the server (and the first render) draws nothing, so the portal never mismatches.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  /** The latest onClose, so a parent's new function does not re-run the focus handling below. */
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab" || !panel.current) return;
      const nodes = [...panel.current.querySelectorAll<HTMLElement>("button, a[href]")];
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
      const back = opener.current;
      if (back && document.contains(back)) back.focus();
    };
  }, [open]);

  if (!open || !mounted) return null;
  const titleId = `unlock-title-${websiteId}`;

  return createPortal(
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div ref={panel} className={styles.modal} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles["modal-top"]}>
          <span className={styles.eyebrow}>{copy.eyebrow}</span>
          <button ref={closeButton} type="button" className={styles.close} aria-label={copy.close} onClick={onClose}>
            <LineIcon name="x" className={styles.ico} />
          </button>
        </div>
        <div className={styles["unlock-mark"]}>
          <LineIcon name="lock" className={styles.ico} />
        </div>
        <h2 id={titleId}>{copy.title}</h2>
        <p className={styles.intro}>{format(copy.intro, { count: slots })}</p>
        <div className={styles.topic}>
          <div className={styles["topic-icon"]}>
            <LineIcon name={topic ? "file" : "cal"} className={styles.ico} />
          </div>
          <div className={styles["topic-copy"]}>
            {topic ? (
              <>
                <span>{topic.date ? format(copy.topicMeta, { date: topic.date }) : copy.plannedForYou}</span>
                <strong>{topic.title}</strong>
              </>
            ) : (
              <>
                <span>{copy.plannedForYou}</span>
                <strong>{format(countForm(locale, lockedCount, copy), { count: lockedCount })}</strong>
              </>
            )}
          </div>
          <LineIcon name="lock" className={`${styles.ico} ${styles.sm}`} />
        </div>
        <div className={styles.benefits}>
          {copy.benefits.map((benefit) => (
            <div key={benefit}>
              <LineIcon name="circlecheck" className={styles.ico} />
              {benefit}
            </div>
          ))}
        </div>
        <div className={styles.actions}>
          <UpgradeLink href={`/billing?site=${encodeURIComponent(websiteId)}#plan`} source={source} className={styles.primary}>
            {copy.cta}
            <LineIcon name="arrow" className={styles.ico} />
          </UpgradeLink>
          <button type="button" className={styles.dismiss} onClick={onClose}>
            {copy.dismiss}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * "Unlock the full power" in the app's top bar, for a website in the Free
 * 3-article flow: opens the same dialog, with how many topics are planned.
 */
export function UnlockHeaderButton({
  copy,
  websiteId,
  slots,
  lockedCount,
  locale,
}: {
  copy: Dec12S2Copy["dialog"];
  websiteId: string;
  slots: number;
  lockedCount: number;
  locale: Locale;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles["header-upgrade"]} aria-label={copy.headerAria} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <LineIcon name="bolt" className={styles.ico} />
        <span className={styles["header-full"]}>{copy.headerFull}</span>
        <span className={styles["header-short"]}>{copy.headerShort}</span>
        <LineIcon name="arrow" className={styles.ico} />
      </button>
      <UnlockDialog
        open={open}
        onClose={() => setOpen(false)}
        copy={copy}
        websiteId={websiteId}
        slots={slots}
        topic={null}
        lockedCount={lockedCount}
        source="header:unlock"
        locale={locale}
      />
    </>
  );
}
