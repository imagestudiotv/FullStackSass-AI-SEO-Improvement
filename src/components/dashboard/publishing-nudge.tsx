"use client";

import { ArrowRight, Bell, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import { useBottomClearOfChat } from "@/components/chat-clearance";
import { Button } from "@/components/ui/button";
import { plural } from "@/lib/i18n/format";
import type { PublishingCenterCopy } from "@/lib/i18n/publishing-center";

/**
 * The publishing reminder, bottom right on Home (design
 * repget-publishing-experience-v2.html, renderNudge).
 *
 * What hides it is this browser's, per website, in localStorage:
 *  - "Remind me tomorrow": hidden for the rest of the UTC day.
 *  - the X: hidden until the set of ready articles changes (a new one is
 *    written, or one is published), so a new article brings it back.
 *
 * Nothing on the server render or the first paint: storage is only readable
 * in the browser, and drawing it then removing it would flash and mismatch.
 */

const PREFIX = "repget:publishing-nudge:";

type Stored = { snoozedOn?: string; dismissed?: string };

function today(): string {
  return new Date().toISOString().slice(0, 10);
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

export function PublishingNudge({
  websiteId,
  readyIds,
  approved,
  review,
  href,
  copy,
}: {
  websiteId: string;
  /** The ready (approved + review) article ids. */
  readyIds: string[];
  approved: number;
  review: number;
  /** The top article's page. */
  href: string;
  copy: PublishingCenterCopy;
}) {
  const signature = readySignature(readyIds);
  const visible = useSyncExternalStore(
    subscribe,
    () => nudgeVisible(readStored(websiteId), signature, today()),
    () => false,
  );
  // Above Crisp's launcher (and any message preview it stacks) when the chat is on.
  const bottom = useBottomClearOfChat(23);
  if (!visible) return null;

  const title = approved ? plural(copy.nudgeTitleApproved, approved) : plural(copy.nudgeTitleReview, review);
  return (
    <aside
      aria-label={copy.nudgeLabel}
      style={{ bottom }}
      className="fixed right-6 z-30 w-[340px] overflow-hidden rounded-xl border border-[#eaded3] bg-card shadow-[0_8px_35px_#2518101c] max-md:right-3 max-md:w-[min(340px,calc(100%-24px))] max-sm:w-[min(310px,calc(100%-24px))] dark:border-border dark:shadow-[0_8px_35px_#0000004d]"
    >
      <div className="flex items-start gap-2.5 px-3.5 pt-[13px] pb-2.5">
        <div className="grid size-[35px] flex-none place-items-center rounded-lg border border-[#f4dccb] bg-[#fff0e4] text-primary dark:border-primary/30 dark:bg-primary/15">
          <Bell className="size-[21px]" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="mb-1 text-sm font-semibold leading-[1.38]">{title}</h3>
          <p className="text-xs text-muted-foreground">{approved ? copy.nudgeBodyApproved : copy.nudgeBodyReview}</p>
        </div>
        <button
          type="button"
          aria-label={copy.nudgeDismiss}
          onClick={() => write(websiteId, { dismissed: signature })}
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
          onClick={() => write(websiteId, { snoozedOn: today() })}
          className="py-[5px] text-[11px] text-[#777] hover:underline dark:text-muted-foreground"
        >
          {copy.nudgeLater}
        </button>
      </div>
    </aside>
  );
}
