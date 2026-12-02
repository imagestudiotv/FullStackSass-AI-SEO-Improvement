"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  AMBIENT,
  TILES,
  heroMotionFrame,
  heroMotionLayout,
  trackProgress,
  type Box,
  type MotionFrame,
  type MotionLayout,
  type Placement,
  type TileName,
} from "./hero-motion-layout";
import styles from "./hero-motion.module.css";

/** The browser's idle time, or a short wait where it has no such thing (Safari). */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 300);
  return () => clearTimeout(id);
}

const X_PATH = "M18.9 2h3.2L15 10.2 23 22h-6.6l-5.3-7.3L4.7 22H1.5l7.9-9L1.5 2h6.7l4.8 6.7L18.9 2Zm-1.2 18h1.8L7.2 3.9H5.3Z";

/** The six tiles' art, as in the design: Google's G and LinkedIn's "in" as letters, the rest drawn. */
const TILE_ART: Record<TileName, ReactNode> = {
  google: "G",
  instagram: (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.6">
      <rect x="4" y="4" width="24" height="24" rx="7" />
      <circle cx="16" cy="16" r="5.5" />
      <circle cx="23" cy="9" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  ),
  linkedin: "in",
  ai: (
    <svg viewBox="0 0 32 32">
      <path d="m15 3 3.5 9.5L28 16l-9.5 3.5L15 29l-3.5-9.5L2 16l9.5-3.5Z" fill="currentColor" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 32 32">
      <rect x="1" y="6" width="30" height="20" rx="6" fill="currentColor" />
      <path d="m13 11 9 5-9 5Z" fill="#fff" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 24 24">
      <path d={X_PATH} fill="currentColor" />
    </svg>
  ),
};

/** The small icons' marks: the design's letters, and its symbols drawn so no font or emoji face changes them. */
function AmbientMark({ mark }: { mark: (typeof AMBIENT)[number][0] }) {
  const drawn = (body: ReactNode) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      {body}
    </svg>
  );
  switch (mark) {
    case "sparkle":
      return drawn(<path d="M12 2.5 14.4 9.6 21.5 12l-7.1 2.4L12 21.5l-2.4-7.1L2.5 12l7.1-2.4Z" fill="currentColor" stroke="none" />);
    case "play":
      return drawn(<path d="M7 4.5v15L19.5 12Z" fill="currentColor" stroke="none" />);
    case "x":
      return drawn(<path d={X_PATH} fill="currentColor" stroke="none" />);
    case "target":
      return drawn(
        <>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="4" />
        </>,
      );
    case "ring":
      return drawn(<circle cx="12" cy="12" r="8" strokeDasharray="2.2 2.6" />);
    case "diamond":
      return drawn(
        <>
          <path d="M12 2.5 21.5 12 12 21.5 2.5 12Z" />
          <path d="M12 8 16 12 12 16 8 12Z" fill="currentColor" stroke="none" />
        </>,
      );
    case "dot":
      return drawn(<circle cx="12" cy="12" r="6.5" fill="currentColor" stroke="none" />);
    case "asterisk":
      return drawn(<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />);
    default:
      return mark;
  }
}

const GLOBE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
    <circle cx="12" cy="12" r="9" />
    <ellipse cx="12" cy="12" rx="4" ry="9" />
    <path d="M3 12h18" />
  </svg>
);

const transform = ({ x, y, rotate, scale }: Placement) =>
  `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${rotate.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

/**
 * The hero's channel icons (client, 2026-12-02, repget-icon-motion (10).html):
 * while the hero stays pinned, scrolling carries the six tiles and the small
 * icons into the website field's globe, the wires brighten, an orange globe
 * flashes on the field and the field "lands" (orange ring). Scrolling back up
 * brings them all back. Replaces the 2026-11-24 signal streams.
 *
 * Decoration only: hidden from screen readers, never in the pointer's way,
 * out of the flow (no layout shift). The server sends an empty layer, so the
 * headline and the field paint first; the icons are added once the page is
 * idle (or at the first scroll) and fade in. One passive scroll listener,
 * throttled to one frame; each frame sets only transforms and opacities.
 *
 * While the field is in use (focused or filled in), everything stays landed,
 * so nothing crosses the field as someone types. Under reduced motion there
 * are no tiles, no pinned scroll and the wires stand still
 * (hero.module.css, hero-motion.module.css).
 */
export function HeroMotion() {
  const root = useRef<HTMLDivElement>(null);
  const wires = useRef<SVGSVGElement>(null);
  const seed = useRef<HTMLSpanElement>(null);
  const tiles = useRef<(HTMLSpanElement | null)[]>([]);
  const ambient = useRef<(HTMLSpanElement | null)[]>([]);
  const [started, setStarted] = useState(false);
  const [layout, setLayout] = useState<MotionLayout | null>(null);
  const [still, setStill] = useState(false);

  // Start once the page is idle, or at the first scroll, whichever comes first.
  useEffect(() => {
    let done = false;
    const start = () => {
      if (done) return;
      done = true;
      window.removeEventListener("scroll", start);
      setStarted(true);
    };
    const cancel = whenIdle(start);
    window.addEventListener("scroll", start, { passive: true, once: true });
    return () => {
      cancel();
      window.removeEventListener("scroll", start);
    };
  }, []);

  useEffect(() => {
    if (!started) return;
    const layer = root.current;
    const hero = layer?.parentElement;
    const track = hero?.parentElement;
    const form = hero?.querySelector("form");
    const input = form?.querySelector("input");
    const lines = wires.current;
    if (!layer || !hero || !track || !form || !input || !lines) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let current: MotionLayout | null = null;
    let trackTop = 0;
    let distance = 1;
    let frame = 0;
    let inView = true;
    let wasLanded = false;
    let lastKey = "";
    let unmounted = false;

    const measure = () => {
      const box = hero.getBoundingClientRect();
      const inHero = (r: DOMRect): Box => ({
        left: r.left - box.left,
        top: r.top - box.top,
        right: r.right - box.left,
        bottom: r.bottom - box.top,
      });
      const field = inHero(form.getBoundingClientRect());
      // The field's globe; on a phone it is hidden for room, so the start of the address instead.
      const icon = form.querySelector("[data-hero-globe]")?.getBoundingClientRect();
      const globe =
        icon && icon.width > 0
          ? {
              x: icon.left - box.left + icon.width / 2,
              y: icon.top - box.top + icon.height / 2,
            }
          : {
              x: input.getBoundingClientRect().left - box.left + 10,
              y: (field.top + field.bottom) / 2,
            };
      /*
        A hero taller than the window (a short phone, a phone on its side)
        pins by its bottom edge instead of its top, so the buttons under the
        field are never held out of sight while the icons move.
      */
      const pin = Math.min(0, Math.round(window.innerHeight - box.height));
      hero.style.setProperty("--hero-pin", `${pin}px`);
      const trackBox = track.getBoundingClientRect();
      trackTop = trackBox.top + window.scrollY - pin;
      distance = Math.max(1, trackBox.height - box.height);
      /*
        What the icons must not rest on: every line of words and every
        button or link outside the field (the field itself the layout adds),
        and the header floating over the pinned hero.
      */
      const text: Box[] = [];
      const content = form.closest("[data-hero-content]");
      if (content) {
        const range = document.createRange();
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent?.trim() || form.contains(node)) continue;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) if (rect.width > 1 && rect.height > 1) text.push(inHero(rect));
        }
        for (const control of content.querySelectorAll("a, button")) {
          const rect = control.getBoundingClientRect();
          if (!form.contains(control) && rect.width > 1 && rect.height > 1) text.push(inHero(rect));
        }
      }
      const header = document.querySelector("header");
      const headerBottom = header ? (parseFloat(getComputedStyle(header).top) || 0) + header.offsetHeight : 0;
      current = heroMotionLayout({
        width: box.width,
        height: box.height,
        field,
        globe,
        tileSizes: tiles.current.map((tile) => tile?.offsetWidth ?? 0),
        ambientSize: ambient.current[0]?.offsetWidth ?? 0,
        text,
        top: headerBottom - pin,
      });
      if (seed.current) {
        const half = seed.current.offsetWidth / 2;
        seed.current.style.transform = `translate3d(${(globe.x - half).toFixed(1)}px,${(globe.y - half).toFixed(1)}px,0)`;
      }
      lastKey = "";
      setLayout(current);
      setStill(motion.matches);
      schedule();
    };

    const pace = (landed: boolean) => {
      if (inView && !document.hidden && !motion.matches && !landed) lines.unpauseAnimations();
      else lines.pauseAnimations();
    };

    const apply = (state: MotionFrame, pulse: boolean) => {
      state.tiles.forEach((place, i) => {
        const tile = tiles.current[i];
        if (!tile) return;
        tile.style.transform = transform(place);
        tile.style.opacity = place.opacity.toFixed(3);
      });
      state.ambient.forEach((place, i) => {
        const node = ambient.current[i];
        if (!node) return;
        node.style.transform = transform(place);
        node.style.opacity = place.opacity.toFixed(3);
      });
      lines.style.opacity = state.wires.toFixed(3);
      if (seed.current) seed.current.style.opacity = state.seed.toFixed(3);
      if (state.landed) {
        form.dataset.landed = "";
        if (pulse && !wasLanded) form.dataset.pulse = "";
      } else {
        delete form.dataset.landed;
        delete form.dataset.pulse;
      }
      wasLanded = state.landed;
      pace(state.landed);
    };

    const draw = () => {
      frame = 0;
      if (!current) return;
      // In use, or no motion wanted: everything stays where it lands.
      const inUse = form.contains(document.activeElement) || input.value !== "";
      const progress = inUse || motion.matches ? 1 : trackProgress(window.scrollY, trackTop, distance);
      const key = `${progress.toFixed(4)} ${inUse}`;
      if (key === lastKey) return;
      lastKey = key;
      apply(heroMotionFrame(current, progress), !inUse && !motion.matches);
    };
    function schedule() {
      if (!unmounted && !frame) frame = requestAnimationFrame(draw);
    }

    const seen = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      pace(wasLanded);
    });
    seen.observe(hero);
    const resized = new ResizeObserver(measure);
    resized.observe(hero);
    // The text too: when it wraps or its font arrives, the field moves without the hero changing size.
    const content = form.closest("[data-hero-content]");
    if (content) resized.observe(content);
    const onVisibility = () => pace(wasLanded);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    form.addEventListener("focusin", schedule);
    form.addEventListener("focusout", schedule);
    form.addEventListener("input", schedule);
    document.addEventListener("visibilitychange", onVisibility);
    motion.addEventListener("change", measure);
    void document.fonts?.ready.then(() => {
      if (!unmounted) measure();
    });
    measure();
    layer.dataset.on = "";

    return () => {
      unmounted = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      resized.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      form.removeEventListener("focusin", schedule);
      form.removeEventListener("focusout", schedule);
      form.removeEventListener("input", schedule);
      document.removeEventListener("visibilitychange", onVisibility);
      motion.removeEventListener("change", measure);
      delete form.dataset.landed;
      delete form.dataset.pulse;
    };
  }, [started]);

  return (
    <div ref={root} className={styles.motion} aria-hidden="true">
      {started ? (
        <>
          <div className={styles.wireLayer}>
            <svg ref={wires} className={styles.wires} focusable="false">
              {layout?.wires.map((wire, index) => (
                <g key={index} className={wire.accent ? styles.accent : styles.plain}>
                  <path d={wire.d} className={styles.wire} />
                  {still
                    ? null
                    : wire.dots.map((dot, at) => (
                        <circle key={at} r={dot.r} className={styles.dot}>
                          <animateMotion path={wire.d} dur={`${dot.seconds}s`} begin={`${dot.begin}s`} repeatCount="indefinite" />
                        </circle>
                      ))}
                </g>
              ))}
            </svg>
          </div>
          <div className={styles.ambient}>
            {AMBIENT.map(([mark, tint], i) => (
              <span
                key={i}
                ref={(node) => {
                  ambient.current[i] = node;
                }}
                className={tint ? `${styles.small} ${styles[tint]}` : styles.small}
              >
                <AmbientMark mark={mark} />
              </span>
            ))}
          </div>
          <div className={styles.tiles}>
            {TILES.map((name, i) => (
              <span
                key={name}
                ref={(node) => {
                  tiles.current[i] = node;
                }}
                className={`${styles.tile} ${styles[name]}`}
              >
                {TILE_ART[name]}
              </span>
            ))}
          </div>
          <span ref={seed} className={styles.seed}>
            {GLOBE}
          </span>
        </>
      ) : null}
    </div>
  );
}
