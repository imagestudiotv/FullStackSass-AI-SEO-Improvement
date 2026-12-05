"use client";

import { useEffect, useState, type ReactNode } from "react";

import { PayIcon, type PayIconName } from "./pay-icon";

/**
 * A button that opens the design's modal (openModal: .overlay >
 * section.modal, with an extra class such as "link-boost-modal") around
 * content the server rendered - e.g. the "Website link spotlight" dialog of
 * /network/verify (design open-link-boost -> linkBoostModal). Closes on
 * Escape, the close button and a click outside.
 */
export function ModalButton({
  label,
  icon,
  className = "btn",
  title,
  sub,
  modalClass = "",
  closeLabel,
  children,
}: {
  label: string;
  icon?: PayIconName;
  className?: string;
  title: string;
  sub?: string;
  modalClass?: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {icon ? <PayIcon name={icon} /> : null} {label}
      </button>
      {open ? (
        <div className="overlay" onClick={(event) => event.target === event.currentTarget && setOpen(false)}>
          <section className={`modal ${modalClass}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
            <div className="modal-head">
              <div>
                <h2 className="rgn-modal-title">{title}</h2>
                {sub ? <p>{sub}</p> : null}
              </div>
              <button type="button" className="iconbtn" aria-label={closeLabel} title={closeLabel} onClick={() => setOpen(false)}>
                <PayIcon name="close" />
              </button>
            </div>
            <div className="modal-body">{children}</div>
          </section>
        </div>
      ) : null}
    </>
  );
}
