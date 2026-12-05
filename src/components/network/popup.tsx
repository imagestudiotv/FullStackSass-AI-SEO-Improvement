"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/**
 * The design's .popup (popupAt / openShareMenu): a fixed menu next to the
 * button that opened it - right-aligned to it, below it, or above it when
 * `above` and there is room - kept inside the window. Closes on a click
 * outside, Escape, scrolling or resizing. Rendered in place (inside .rgn)
 * so its scoped styles apply.
 */
export function Popup({
  anchor,
  onClose,
  className = "",
  label,
  above = false,
  children,
}: {
  anchor: RefObject<HTMLElement | null>;
  onClose: () => void;
  className?: string;
  label: string;
  above?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = box.current;
    const button = anchor.current;
    if (!menu || !button) return;
    const r = button.getBoundingClientRect();
    const left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, r.right - menu.offsetWidth));
    const up = r.top - menu.offsetHeight - 8;
    const down = r.bottom + 7;
    const top = above && up >= 8 ? up : Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 8, down));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.style.visibility = "visible";
    menu.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
  }, [anchor, above]);

  useEffect(() => {
    const outside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (box.current?.contains(target) || anchor.current?.contains(target)) return;
      onClose();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        anchor.current?.focus();
      }
    };
    const away = () => onClose();
    document.addEventListener("mousedown", outside);
    window.addEventListener("keydown", key);
    window.addEventListener("scroll", away, { passive: true });
    window.addEventListener("resize", away);
    return () => {
      document.removeEventListener("mousedown", outside);
      window.removeEventListener("keydown", key);
      window.removeEventListener("scroll", away);
      window.removeEventListener("resize", away);
    };
  }, [anchor, onClose]);

  return (
    <div ref={box} className={`popup ${className}`.trim()} role="menu" aria-label={label} style={{ left: 0, top: 0, visibility: "hidden" }}>
      {children}
    </div>
  );
}
