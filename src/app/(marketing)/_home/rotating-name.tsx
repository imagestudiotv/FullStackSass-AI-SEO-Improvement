"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { rotateNames } from "./rotating-name-timer";

/**
 * The hero title's last word: one assistant's name at a time (sections/hero-title.tsx).
 *
 * Every name is in the server's HTML, the first one showing, so nothing
 * appears or moves when the script starts; without it the first name stays.
 * This only says which name is `shown`, which one has just `left` (upwards)
 * and which are to come (`next`, waiting below): the movement is CSS.
 *
 * Decoration: the heading has its own words for a screen reader.
 */
export function RotatingName({ className, names }: { className: string; names: { name: string; className: string; mark: ReactNode }[] }) {
  const box = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  const count = names.length;

  useEffect(() => {
    if (!box.current) return;
    return rotateNames({
      box: box.current,
      page: document,
      reduced: window.matchMedia("(prefers-reduced-motion: reduce)"),
      next: () => setShown((now) => (now + 1) % count),
    });
  }, [count]);

  return (
    <span ref={box} className={className} aria-hidden="true">
      {names.map((item, i) => (
        <span key={item.name} className={item.className} data-name={item.name} data-place={i === shown ? "shown" : i === (shown + count - 1) % count ? "left" : "next"}>
          {item.mark}
        </span>
      ))}
    </span>
  );
}
