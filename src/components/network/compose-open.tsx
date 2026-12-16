"use client";

import type { ReactNode } from "react";

import type { ComposeFormat } from "@/lib/club/compose-fields";

/**
 * How a button anywhere on the feed or on Business Opportunities opens the
 * post window (composer.tsx listens). It is a link to the same page with
 * ?compose=<format>, so it works before the page's scripts have loaded too.
 */

export const COMPOSE_EVENT = "rgn-compose";

/** Asks the page's composer to open with a format; false when there is none on the page. */
export function openComposer(format: ComposeFormat): boolean {
  return !window.dispatchEvent(new CustomEvent<ComposeFormat>(COMPOSE_EVENT, { detail: format, cancelable: true }));
}

export function ComposeLink({ format, href, className, children }: { format: ComposeFormat; href: string; className?: string; children: ReactNode }) {
  return (
    <a
      className={className}
      href={href}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        if (openComposer(format)) event.preventDefault();
      }}
    >
      {children}
    </a>
  );
}
