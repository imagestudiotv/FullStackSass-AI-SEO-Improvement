"use client";

import type { MouseEvent, ReactNode } from "react";

/**
 * A link to a part of this page ("#pricing") that glides there, as the
 * step-34 design's `data-rg-inline-pricing` does - and jumps at once under
 * reduced motion. Without JavaScript it is a plain anchor, so it still goes
 * there. The address keeps no hash, as in the design.
 */
export function SmoothAnchor({ href, className, children }: { href: `#${string}`; className?: string; children: ReactNode }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(href.slice(1));
    if (!target) return;
    event.preventDefault();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
  };
  return (
    <a href={href} className={className} onClick={onClick}>
      {children}
    </a>
  );
}
