import { useEffect, useRef, useState } from "react";

export const lessMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that runs up from zero, then to each new value, in a moment; at once for someone who asked for less motion. */
export function useCountUp(target: number, ms = 700): number {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (start === target) return;
    let frame = 0;
    const began = performance.now();
    const quick = lessMotion() || document.hidden;
    const step = (now: number) => {
      const part = quick ? 1 : Math.min(1, (now - began) / ms);
      const value = Math.round(start + (target - start) * (1 - (1 - part) ** 3));
      from.current = value;
      setShown(value);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}
