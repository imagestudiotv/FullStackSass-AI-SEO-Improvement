"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { Icon } from "./icon";

/** The modals open now, the one on top last. */
const openModals: symbol[] = [];

/**
 * The design's modal (openModal: .overlay > section.modal with .modal-head
 * and .modal-body), rendered in place inside the .rgn tree so its scoped
 * styles apply. Closes on Escape, the close button and a click outside.
 * With one open over another (the crop editor over Edit your profile),
 * Escape closes the one on top only.
 */
export function Modal({ title, sub, size = "", closeLabel, onClose, children }: { title: string; sub?: string; size?: "" | "wide" | "narrow" | "pro-split-modal"; closeLabel: string; onClose: () => void; children: ReactNode }) {
  const self = useRef<symbol | null>(null);
  useEffect(() => {
    const me = Symbol("modal");
    self.current = me;
    openModals.push(me);
    return () => {
      openModals.splice(openModals.indexOf(me), 1);
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || openModals.at(-1) !== self.current) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);
  return (
    <div className="overlay" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section className={`modal ${size}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h2 className="rgn-modal-title">{title}</h2>
            {sub ? <p>{sub}</p> : null}
          </div>
          <button type="button" className="iconbtn" aria-label={closeLabel} title={closeLabel} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}
