"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * A link to a part of the case study. A plain #link without JavaScript; with
 * it, the part opens first when it is a closed <details> (the original
 * report), the page scrolls smoothly unless the visitor asked for less
 * motion, and keyboard focus goes along.
 */
export function StoryLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  function go(event: MouseEvent<HTMLAnchorElement>) {
    // A new tab or window, or a copy of the link: the browser's own.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(to);
    if (!target) return;
    event.preventDefault();
    const closed = target.closest("details");
    if (closed) closed.open = true;
    if (window.location.hash !== `#${to}`) window.history.pushState(null, "", `#${to}`);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
  }
  return (
    <a href={`#${to}`} className={className} onClick={go}>
      {children}
    </a>
  );
}
