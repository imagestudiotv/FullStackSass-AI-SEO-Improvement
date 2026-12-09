"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * How far an element has travelled through the window, 0 (its top at the
 * window's bottom) to 1 (its bottom at the window's top) - the step-34
 * design's `(innerHeight - r.top) / (innerHeight + r.height)`, clamped.
 */
export function scrollProgress(top: number, height: number, viewport: number): number {
  const p = (viewport - top) / Math.max(1, viewport + height);
  return Math.max(0, Math.min(1, p));
}

/**
 * The 3D drawings of the step-34 homepage (AI visibility, Why choose RepGet,
 * Network and Backlink Exchange) turn a little as the page scrolls past them.
 * This wrapper sets ONE custom property, `--p` (0..1, see scrollProgress), on
 * its element, and each section's stylesheet derives its own angles from it
 * with calc() - the design's per-section formulas, without a script each.
 *
 * Decoration only: one passive scroll listener per drawing, throttled to a
 * frame, and only while the drawing is near the screen (IntersectionObserver).
 * The server sends `--p: .5` (the middle pose), so the first paint is the
 * finished drawing and nothing shifts. Under reduced motion it stays at .5.
 */
export function ScrollProgress({
  className,
  children,
  role,
  ariaLabel,
}: {
  className?: string;
  children: ReactNode;
  role?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let near = false;

    const draw = () => {
      frame = 0;
      if (motion.matches) {
        node.style.setProperty("--p", "0.5");
        return;
      }
      const r = node.getBoundingClientRect();
      node.style.setProperty("--p", scrollProgress(r.top, r.height, window.innerHeight).toFixed(4));
    };
    const schedule = () => {
      if (near && !frame) frame = requestAnimationFrame(draw);
    };
    const seen = new IntersectionObserver(
      (entries) => {
        near = entries[entries.length - 1].isIntersecting;
        if (near) schedule();
      },
      { rootMargin: "100px 0px" },
    );
    seen.observe(node);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    motion.addEventListener("change", draw);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", draw);
    };
  }, []);

  return (
    <div ref={ref} className={className} role={role} aria-label={ariaLabel} style={{ "--p": 0.5 } as CSSProperties}>
      {children}
    </div>
  );
}
