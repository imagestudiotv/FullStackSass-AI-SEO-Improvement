"use client";

import { useState } from "react";

/**
 * The logo wall's "Pause animation" button (step-34 design,
 * `data-rg-motion-pause`): puts the section's `pausedClass` on it, and turns
 * into "Resume animation" with a play icon. Hidden under reduced motion,
 * where the wall stands still anyway (integrations-wall.module.css).
 */
export function IntegrationsPause({
  className,
  pausedClass,
  labels,
}: {
  className: string;
  pausedClass: string;
  labels: { pause: string; resume: string; pauseLabel: string; resumeLabel: string };
}) {
  const [paused, setPaused] = useState(false);

  return (
    <button
      type="button"
      className={className}
      aria-pressed={paused}
      aria-label={paused ? labels.resumeLabel : labels.pauseLabel}
      onClick={(event) => {
        const next = !paused;
        event.currentTarget.closest("section")?.classList.toggle(pausedClass, next);
        setPaused(next);
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {paused ? (
          <path d="M9 5l11 7-11 7z" fill="currentColor" />
        ) : (
          <path d="M9 5v14M15 5v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
      <span>{paused ? labels.resume : labels.pause}</span>
    </button>
  );
}
