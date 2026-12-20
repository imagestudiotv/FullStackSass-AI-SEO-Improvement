"use client";

import { useEffect, useRef } from "react";

import { CLIP_HEIGHT, CLIP_WIDTH } from "@/lib/marketing/product-tools";

/**
 * A tool's recording (public/features/), silent and looping; the still
 * picture only for someone who asked for less motion. Nothing is downloaded
 * until it is on screen.
 */
export function ToolClip({ mp4, poster, label, className }: { mp4: string; poster: string; label: string; className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = video.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const watch = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void element.play().catch(() => {});
      else element.pause();
    });
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return <video ref={video} src={mp4} poster={poster} width={CLIP_WIDTH} height={CLIP_HEIGHT} muted loop playsInline preload="none" aria-label={label} className={className} />;
}
