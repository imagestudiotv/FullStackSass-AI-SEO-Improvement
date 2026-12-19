"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * The publisher buttons and the panel each one shows ("Written in your
 * voice.", article-showcase.tsx, which draws everything inside them on the
 * server). The design's own script: a press shows that publisher's panel, the
 * arrow keys move to the next one and show it, round the ends.
 */
export function ArticleTabs({
  label,
  className,
  panelClassName,
  items,
}: {
  label: string;
  className: string;
  panelClassName: string;
  items: { id: string; tab: ReactNode; panel: ReactNode }[];
}) {
  const [shown, setShown] = useState(0);
  const group = useRef<HTMLDivElement>(null);

  function move(event: KeyboardEvent, index: number) {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + items.length) % items.length;
    group.current?.querySelectorAll("button")[next]?.focus();
    setShown(next);
  }

  return (
    <>
      <div ref={group} className={className} role="group" aria-label={label}>
        {items.map((item, index) => (
          <button key={item.id} type="button" aria-pressed={index === shown} aria-controls={item.id} onClick={() => setShown(index)} onKeyDown={(event) => move(event, index)}>
            {item.tab}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div key={item.id} id={item.id} className={panelClassName} hidden={index !== shown}>
          {item.panel}
        </div>
      ))}
    </>
  );
}
