"use client";

import { ArrowRight, Bell, X } from "lucide-react";
import Link from "next/link";
import { useRef, useSyncExternalStore } from "react";

import { useBottomClearOfChat } from "@/components/chat-clearance";
import { SETUP_TRACKER_SELECTOR, useFloatingClearance } from "@/components/floating-clearance";
import { Button } from "@/components/ui/button";
import { dismissPublishingNudge, snoozePublishingNudge } from "@/lib/dashboard/publishing-nudge-actions";
import { plural } from "@/lib/i18n/format";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";

/**
 * The publishing reminder, bottom right on Home (design
 * repget-publishing-experience-v2.html, renderNudge).
 *
 * What hides it is the person's, per website, kept on the server so it holds
 * on every device (client, 2026-12-12: "It's saying the same thing each
 * day"; lib/dashboard/publishing-nudge-state.ts):
 *  - "Remind me tomorrow": hidden until their next midnight.
 *  - the X: hidden for a week, whatever is written meanwhile (client,
 *    2026-12-16: a new article every day brought it back every day), and after
 *    that for as long as the same articles are ready.
 * The page passes what the server knows (serverHidden). This browser's
 * localStorage is only an instant cache of a click, so the reminder goes at
 * once and stays gone while the server write is on its way.
 *
 * Nothing on the server render or the first paint: storage is only readable
 * in the browser, and drawing it then removing it would flash and mismatch.
 */

const PREFIX = "repget:publishing-nudge:";

type Stored = {
  snoozedOn?: string;
  dismissed?: string;
  /** The first day after the X's week, YYYY-MM-DD. */
  closedUntil?: string;
};

/** Days the X hides it, whatever changes. The server's is CLOSE_DAYS (lib/dashboard/publishing-nudge-state.ts). */
const CLOSED_DAYS = 7;

/** Today in the viewer's own time zone, YYYY-MM-DD. */
export function localDay(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The viewer's next midnight, as an instant: when "Remind me tomorrow" ends. */
export function nextLocalMidnight(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

/** The day the X's week ends: seven full days from today. */
export function closedUntil(now: Date = new Date()): string {
  return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + CLOSED_DAYS + 1));
}

/** The ready set, order-free. */
export function readySignature(ids: string[]): string {
  return [...ids].sort().join(",");
}

function readStored(websiteId: string): Stored {
  try {
    const raw = window.localStorage.getItem(PREFIX + websiteId);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return value && typeof value === "object" ? (value as Stored) : {};
  } catch {
    return {};
  }
}

/** Whether the reminder shows, given what this browser stored. Pure, for tests. */
export function nudgeVisible(stored: Stored, signature: string, day: string): boolean {
  if (stored.snoozedOn && stored.snoozedOn >= day) return false;
  if (stored.closedUntil && stored.closedUntil > day) return false;
  if (stored.dismissed !== undefined && stored.dismissed === signature) return false;
  return true;
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab snoozing or dismissing it hides it here too.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function write(websiteId: string, patch: Stored) {
  try {
    window.localStorage.setItem(PREFIX + websiteId, JSON.stringify({ ...readStored(websiteId), ...patch }));
  } catch {
    // Storage unavailable (private mode): the reminder simply stays.
  }
  listeners.forEach((listener) => listener());
}

/**
 * The reminder's distance from the bottom: `clear` (above the chat and the
 * "Set up" badge), and never lower than 12px above the phone's bottom menu
 * bar, which sets --app-bottom-nav-h only while it shows (720px and narrower).
 */
export function nudgeBottom(clear: number): string {
  return `max(${clear}px, calc(var(--app-bottom-nav-h, 0px) + 12px))`;
}

export function PublishingNudge({
  websiteId,
  readyIds,
  approved,
  review,
  href,
  body,
  copy,
  serverHidden = false,
}: {
  websiteId: string;
  /** This person already hid it on some device (snoozed today, or closed it this week or with these articles). */
  serverHidden?: boolean;
  /** The ready (approved + review) article ids. */
  readyIds: string[];
  approved: number;
  review: number;
  /** The newest ready article's page. */
  href: string;
  /** Names that article (lib/i18n/dec16-live.ts). */
  body: string;
  copy: PublishingCenterCopy;
}) {
  const signature = readySignature(readyIds);
  const visible = useSyncExternalStore(
    subscribe,
    () => !serverHidden && nudgeVisible(readStored(websiteId), signature, localDay()),
    () => false,
  );
  /*
    Above Crisp's launcher (and any message preview it stacks) when the chat
    is on, and above the "Set up" badge when it shows (tester, 2026-12-15: the
    badge sat on this text; components/floating-clearance.ts). On a phone,
    above the bottom menu bar too (--app-bottom-nav-h, components/
    app-bottom-nav.css): it was drawn behind the bar, "Remind me tomorrow"
    out of reach.
  */
  const bottom = useBottomClearOfChat(23, SETUP_TRACKER_SELECTOR);
  // The page keeps room under its last line for this reminder.
  const ref = useRef<HTMLElement>(null);
  useFloatingClearance(ref, visible, bottom);
  if (!visible) return null;

  const title = approved ? plural(copy.nudgeTitleApproved, approved) : plural(copy.nudgeTitleReview, review);
  return (
    <aside
      ref={ref}
      data-slot="publishing-nudge"
      aria-label={copy.nudgeLabel}
      style={{ bottom: nudgeBottom(bottom) }}
      className="fixed right-6 z-30 w-[340px] overflow-hidden rounded-xl border border-[#eaded3] bg-card shadow-[0_8px_35px_#2518101c] max-md:right-3 max-md:w-[min(340px,calc(100%-24px))] max-sm:w-[min(310px,calc(100%-24px))] dark:border-border dark:shadow-[0_8px_35px_#0000004d]"
    >
      <div className="flex items-start gap-2.5 px-3.5 pt-[13px] pb-2.5">
        <div className="grid size-[35px] flex-none place-items-center rounded-lg border border-[#f4dccb] bg-[#fff0e4] text-primary dark:border-primary/30 dark:bg-primary/15">
          <Bell className="size-[21px]" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="mb-1 text-sm font-semibold leading-[1.38]">{title}</h3>
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{body}</p>
        </div>
        <button
          type="button"
          aria-label={copy.nudgeDismiss}
          onClick={() => {
            write(websiteId, { dismissed: signature, closedUntil: closedUntil() });
            // The cache already hid it here; a failed save only means another device still shows it.
            dismissPublishingNudge(websiteId, readyIds).catch(() => {});
          }}
          className="ml-px rounded-sm text-[#888] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-3.5 pb-[13px] pl-[59px] max-sm:pl-3.5">
        <Button asChild>
          <Link href={href}>
            <ArrowRight aria-hidden="true" />
            {approved ? copy.nudgeCtaApproved : copy.nudgeCtaReview}
          </Link>
        </Button>
        <button
          type="button"
          onClick={() => {
            write(websiteId, { snoozedOn: localDay() });
            snoozePublishingNudge(websiteId, nextLocalMidnight().toISOString()).catch(() => {});
          }}
          className="py-[5px] text-[11px] text-[#777] hover:underline dark:text-muted-foreground"
        >
          {copy.nudgeLater}
        </button>
      </div>
    </aside>
  );
}
