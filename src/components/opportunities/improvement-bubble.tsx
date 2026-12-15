"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

import { useBottomClearOfChat } from "@/components/chat-clearance";
import { FLOATING_CHANGED_EVENT, IMPROVEMENT_BUBBLE_SLOT, useFloatingClearance } from "@/components/floating-clearance";
import type { ImprovementBubbleCopy } from "@/lib/i18n/improvement-bubble";

/**
 * "New website improvement - View recommendation", a small bubble at the
 * bottom right of every dashboard page, pointing at the "Set up" icon (Daniel,
 * 15 Dec 2026). Only for an improvement nobody has opened yet: opening it,
 * "Remind me later" and "Not interested" all end it, on every device. The X
 * ends it for this improvement in this browser; the next one shows again.
 *
 * Nothing on the server render: storage is only readable in the browser.
 */

const KEY = "repget:improvement-bubble-closed";
/** The "Set up" icon's own place (components/setup-tracker.tsx): clear of the chat launcher. */
const LAUNCHER_CLEARANCE = 112;

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

let closedHere: string | null = null;
function closedId(): string | null {
  if (closedHere) return closedHere;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function close(id: string) {
  closedHere = id;
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Storage unavailable (private mode): closed until the next full load.
  }
  listeners.forEach((listener) => listener());
}

/** Not on the improvements page itself, nor once closed. Pure, for tests. */
export function bubbleVisible(id: string, closed: string | null, pathname: string | null): boolean {
  return closed !== id && !/\/improvements(\/|$)/.test(pathname ?? "");
}

export function ImprovementBubble({ id, href, besideSetup, copy }: { id: string; href: string; /** The "Set up" icon is on screen (from 640px up). */ besideSetup: boolean; copy: ImprovementBubbleCopy }) {
  const pathname = usePathname();
  const visible = useSyncExternalStore(subscribe, () => bubbleVisible(id, closedId(), pathname), () => false);
  if (!visible) return null;
  return <Bubble id={id} href={href} besideSetup={besideSetup} copy={copy} />;
}

export function Bubble({ id, href, besideSetup, copy }: { id: string; href: string; besideSetup: boolean; copy: ImprovementBubbleCopy }) {
  const ref = useRef<HTMLElement>(null);
  const bottom = useBottomClearOfChat(LAUNCHER_CLEARANCE);
  useFloatingClearance(ref, true, bottom);
  // The publishing reminder stacks above this too.
  useEffect(() => {
    window.dispatchEvent(new Event(FLOATING_CHANGED_EVENT));
    return () => {
      window.dispatchEvent(new Event(FLOATING_CHANGED_EVENT));
    };
  }, [bottom]);

  return (
    <aside
      ref={ref}
      data-slot={IMPROVEMENT_BUBBLE_SLOT}
      aria-label={copy.title}
      // Level with the middle of the 42px icon; on a phone, above the bottom menu bar.
      style={{ bottom: `max(${bottom - 10}px, calc(var(--app-bottom-nav-h, 0px) + 12px))` }}
      className={`fixed right-4 z-30 w-max max-w-[calc(100vw-2rem)] rounded-xl border bg-card shadow-lg ${besideSetup ? "sm:right-[70px]" : ""} [body:has([data-setup-open])_&]:hidden max-md:[body:has([data-slot=publishing-nudge])_&]:hidden max-md:[body:has([data-opportunity-card])_&]:hidden`}
    >
      {besideSetup ? <span aria-hidden="true" className="absolute top-1/2 -right-[6px] hidden size-2.5 -translate-y-1/2 rotate-45 border-t border-r bg-card sm:block" /> : null}
      <div className="flex items-start gap-2 py-2.5 pr-2 pl-3.5">
        <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" />
        <div className="min-w-0 pr-5">
          <p className="text-[13px] leading-5 font-semibold">{copy.title}</p>
          <Link href={href} className="inline-flex items-center gap-1.5 text-[13px] leading-5 font-medium text-primary hover:underline">
            {copy.link}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <button type="button" onClick={() => close(id)} aria-label={copy.close} className="-mt-0.5 grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
