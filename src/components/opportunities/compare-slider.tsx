"use client";

import { MoveHorizontal } from "lucide-react";
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Before / after, one over the other, with a handle to drag (Website
 * improvements, 12 Dec ticket). The handle is a real range input, so it works
 * with a mouse, a finger and the keyboard (arrow keys, Home, End) and a
 * screen reader hears its value. The "after" sits underneath and the
 * "before" is clipped from the right as the handle moves.
 */
export function CompareSlider({
  before,
  after,
  beforeLabel,
  afterLabel,
  label,
  hint,
  aspect = "16 / 10",
  className,
}: {
  before: string;
  after: string;
  beforeLabel: string;
  afterLabel: string;
  /** The control's accessible name. */
  label: string;
  hint: string;
  /** The frame's shape: a desktop capture, or a phone's. */
  aspect?: string;
  className?: string;
}) {
  const [position, setPosition] = useState(50);
  const hintId = useId();

  return (
    <figure className={cn("relative w-full overflow-hidden rounded-xl border bg-muted shadow-sm select-none has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/60", className)} style={{ aspectRatio: aspect }} data-compare-slider>
      {/* eslint-disable-next-line @next/next/no-img-element -- a signed, short-lived picture; next/image would cache it */}
      <img src={after} alt={afterLabel} className="absolute inset-0 size-full object-cover object-top" draggable={false} />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
        <img src={before} alt="" className="absolute inset-0 size-full object-cover object-top" draggable={false} />
      </div>
      {/* The labels sit at the bottom: at the top they hid the website's logo (15 Dec). */}
      <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-black/70 px-2.5 py-1 text-xs font-semibold text-white">{beforeLabel}</span>
      <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">{afterLabel}</span>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(0,0,0,.15)]" style={{ left: `${position}%` }} aria-hidden="true">
        <span className="absolute top-1/2 left-1/2 grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-background text-foreground shadow-lg">
          <MoveHorizontal className="size-5" />
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={position}
        onChange={(event) => setPosition(Number(event.currentTarget.value))}
        aria-label={label}
        aria-describedby={hintId}
        aria-valuetext={`${position}%`}
        className="absolute inset-0 size-full cursor-ew-resize touch-pan-y appearance-none bg-transparent opacity-0 [&::-webkit-slider-thumb]:size-10 [&::-webkit-slider-thumb]:appearance-none"
      />
      <figcaption id={hintId} className="sr-only">
        {hint}
      </figcaption>
    </figure>
  );
}
