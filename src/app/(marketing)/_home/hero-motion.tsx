"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

import {
  ACCENT_ROWS,
  TILES,
  WIRE_ROWS,
  WIRE_VIEW,
  heroScrollPlan,
  heroScrollState,
  heroWires,
  signalTiming,
  startPose,
  tilePoses,
  tileTransform,
  type HeroGeometry,
  type ScrollPlan,
  type TileName,
} from "./hero-motion-layout";
import styles from "./hero-motion.module.css";

const X_PATH = "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.154h7.594l5.243 6.932 6.064-6.933Zm-1.29 19.492h2.039L6.488 3.24H4.3Z";
const CHATGPT_PETAL = "M10.7457 1.568a4.49 4.49 0 0 1 2.8817 1.04L8.618 5.5a.79.79 0 0 0-.3958.6872v6.79L6.1872 11.802V6.072a4.505 4.505 0 0 1 4.5585-4.504Z";
const CHATGPT_KNOT =
  "M22.2819 9.8211a5.9859 5.9859 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A5.9859 5.9859 0 0 0 10.7457 0 6.0462 6.0462 0 0 0 4.99 4.1814a5.9859 5.9859 0 0 0-3.9959 2.8913 6.0462 6.0462 0 0 0 .7559 7.0816 5.9859 5.9859 0 0 0 .5157 4.9108 6.0462 6.0462 0 0 0 6.5098 2.9A5.9859 5.9859 0 0 0 13.2543 24a6.0462 6.0462 0 0 0 5.7557-4.1814 5.9859 5.9859 0 0 0 3.9959-2.8913 6.0462 6.0462 0 0 0-.724-7.1062Z";

/** The six tiles' faces, as the design draws them. */
const TILE_ART: Record<TileName, ReactNode> = {
  instagram: (
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="6">
      <rect x="6" y="6" width="52" height="52" rx="15" />
      <circle cx="32" cy="32" r="13" />
      <circle cx="47" cy="17" r="3" fill="currentColor" stroke="none" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 70 60">
      <rect x="1" y="7" width="68" height="46" rx="13" fill="white" />
      <path fill="#ed3a40" d="M28 18 47 30 28 42Z" />
    </svg>
  ),
  google: (
    <svg viewBox="0 0 48 48">
      <path fill="#4285F4" d="M43.6 24.5c0-1.6-.1-3-.4-4.5H24v8.5h11a9.4 9.4 0 0 1-4.1 6.2v5.5h6.6c3.9-3.6 6.1-9 6.1-15.7Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.6-5.5c-1.8 1.2-4.2 1.9-6.9 1.9-5.3 0-9.9-3.6-11.5-8.5H5.7v5.7A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.5 27.1a12 12 0 0 1 0-6.2v-5.7H5.7a20 20 0 0 0 0 17.6Z" />
      <path fill="#EA4335" d="M24 12.4c3 0 5.7 1 7.8 3.1l5.8-5.8A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.7 15.2l6.8 5.7c1.6-4.9 6.2-8.5 11.5-8.5Z" />
    </svg>
  ),
  chatgpt: (
    <svg viewBox="0 0 24 24">
      <defs>
        <mask id="hero-chatgpt-cutout" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="white" />
          {[0, 60, 120, 180, 240, 300].map((turn) => (
            <path key={turn} d={CHATGPT_PETAL} transform={`rotate(${turn} 12 12)`} fill="black" />
          ))}
          <path d="M12 8.65 14.9 10.325V13.675L12 15.35 9.1 13.675V10.325Z" fill="black" />
        </mask>
      </defs>
      <path fill="#111111" mask="url(#hero-chatgpt-cutout)" d={CHATGPT_KNOT} />
    </svg>
  ),
  linkedin: <span className={styles.letter}>in</span>,
  x: (
    <svg viewBox="0 0 24 24">
      <path fill="currentColor" d={X_PATH} />
    </svg>
  ),
};

/** The 13 slices of a tile's thickness, from its back (-0.47) to its face (0.47). */
const DEPTH_LAYERS = Array.from({ length: 13 }, (_, i) => Number((-0.47 + i * 0.078).toFixed(3)));

const FIRST_WIRES = heroWires(null);

/**
 * The hero's channel tiles (client 2026-12-08, step-34 design, ticket point
 * 3: "a strong effect with icons scrolling and stops on start free trial box
 * to grab attention"). The rules are hero-motion-layout.ts; this measures
 * the page and applies them:
 *
 *  - the scene (`[data-hero-scene]`, hero + ribbon) pins once the field has
 *    risen to about the middle of the window (`--pin-top`), and adds the
 *    scroll the flight and the hold need (`--hold-distance`);
 *  - over that scroll the six tiles fly in through depth and dock three on
 *    each side of the field (on a phone, with no room beside it, they fade
 *    out on the way instead), the hero gets `data-docked`;
 *  - then, while the scene `data-holding`, the field rings orange, a
 *    spotlight sits behind it and the wires light up with travelling dots;
 *  - scrolling back up plays it backwards.
 *
 * Decoration only: hidden from screen readers, never in the pointer's way,
 * out of the flow (no layout shift). The server draws the tiles in their
 * first pose, so the first paint is the design's and nothing pops in. One
 * passive scroll listener, one frame at most per scroll; each frame writes
 * CSS variables and transforms only.
 *
 * Reduced motion: nothing pins, no extra scroll, the tiles stand still in
 * their first pose and the wires carry no dots (hero-motion.module.css).
 */
export function HeroMotion() {
  const root = useRef<HTMLDivElement>(null);
  const tiles = useRef<(HTMLDivElement | null)[]>([]);
  const wires = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const layer = root.current;
    const hero = layer?.parentElement;
    const scene = hero?.closest<HTMLElement>("[data-hero-scene]");
    const form = hero?.querySelector("form");
    const svg = wires.current;
    if (!layer || !hero || !scene || !form || !svg) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let geom: HeroGeometry | null = null;
    let plan: ScrollPlan | null = null;
    let frame = 0;
    let lastKey = "";
    let unmounted = false;

    const measure = () => {
      const reduced = motion.matches;
      const rect = hero.getBoundingClientRect();
      const box = form.getBoundingClientRect();
      const top = box.top - rect.top;
      geom = {
        width: rect.width,
        height: rect.height,
        form: { left: box.left - rect.left, right: box.right - rect.left, top, height: box.height },
        tiles: Object.fromEntries(
          TILES.map((name, i) => {
            const tile = tiles.current[i];
            const size = tile?.offsetWidth ?? 0;
            return [name, { x: (tile?.offsetLeft ?? 0) + size / 2, y: (tile?.offsetTop ?? 0) + size / 2, size }];
          }),
        ),
      };
      const sceneTop = scene.getBoundingClientRect().top + window.scrollY;
      // The site header is the page's first <header> (marketing-nav.tsx).
      const headerHeight = document.querySelector<HTMLElement>("header")?.offsetHeight ?? 74;
      plan = heroScrollPlan({
        sceneTop,
        formMiddle: top + box.height / 2,
        formHeight: box.height,
        headerHeight,
        viewport: window.innerHeight,
        reduced,
      });
      hero.style.setProperty("--attention-y", `${(((top + box.height / 2) / rect.height) * 100).toFixed(2)}%`);
      scene.style.setProperty("--pin-top", `${plan.pinTop}px`);
      scene.style.setProperty("--hold-distance", `${plan.holdDistance}px`);
      scene.dataset.motionEnd = String(plan.motionTravel);
      if (reduced) delete scene.dataset.pinnable;
      else scene.dataset.pinnable = "";
      // The wires end at the field's edges, wherever the text has put it.
      const paths = heroWires(geom);
      svg.querySelectorAll<SVGPathElement>("[data-wire]").forEach((path) => {
        const d = paths[Number(path.dataset.wire)];
        if (d) path.setAttribute("d", d);
      });
      lastKey = "";
      schedule();
    };

    const draw = () => {
      frame = 0;
      if (!geom || !plan) return;
      const reduced = motion.matches;
      const state = heroScrollState(window.scrollY, plan, reduced);
      const key = `${state.progress.toFixed(4)} ${state.holding} ${reduced}`;
      if (key === lastKey) return;
      lastKey = key;
      const poses = tilePoses(geom, state.progress, reduced);
      TILES.forEach((name, i) => {
        const tile = tiles.current[i];
        const pose = poses[name];
        if (!tile || !pose) return;
        tile.style.setProperty("--dx", `${pose.dx.toFixed(1)}px`);
        tile.style.setProperty("--dy", `${pose.dy.toFixed(1)}px`);
        tile.style.setProperty("--sc", pose.scale.toFixed(4));
        tile.style.setProperty("--bob", `${pose.bob.toFixed(2)}px`);
        tile.style.opacity = pose.opacity === 1 ? "" : pose.opacity.toFixed(3);
        tile.style.transform = tileTransform(pose);
      });
      if (state.docked) hero.dataset.docked = "";
      else delete hero.dataset.docked;
      if (state.holding) scene.dataset.holding = "";
      else delete scene.dataset.holding;
    };
    function schedule() {
      if (!unmounted && !frame) frame = requestAnimationFrame(draw);
    }

    // "Scroll to bring the channels together": to the end of the flight, then on to Meet RepGet.
    const hint = hero.querySelector<HTMLAnchorElement>("[data-hero-hint]");
    const onHint = (event: MouseEvent) => {
      const smooth: ScrollBehavior = motion.matches ? "instant" : "smooth";
      if (plan && scene.dataset.pinnable !== undefined && scene.dataset.holding === undefined) {
        const target = plan.motionTravel + 30;
        if (window.scrollY < target) {
          event.preventDefault();
          window.scrollTo({ top: target, behavior: smooth });
          return;
        }
      }
      const next = document.getElementById("preview-workspace");
      if (next) {
        event.preventDefault();
        next.scrollIntoView({ behavior: smooth });
      }
    };

    const resized = new ResizeObserver(measure);
    resized.observe(hero);
    const content = form.closest("[data-hero-content]");
    if (content) resized.observe(content);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    motion.addEventListener("change", measure);
    hint?.addEventListener("click", onHint);
    void document.fonts?.ready.then(() => {
      if (!unmounted) measure();
    });
    measure();

    return () => {
      unmounted = true;
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      motion.removeEventListener("change", measure);
      hint?.removeEventListener("click", onHint);
      delete scene.dataset.pinnable;
      delete scene.dataset.holding;
      delete hero.dataset.docked;
    };
  }, []);

  return (
    <div ref={root} className={styles.motion} aria-hidden="true">
      <svg
        ref={wires}
        className={styles.wires}
        viewBox={`0 0 ${WIRE_VIEW.width} ${WIRE_VIEW.height}`}
        preserveAspectRatio="none"
        focusable="false"
      >
        <g>
          {FIRST_WIRES.map((d, i) => (
            <path
              key={i}
              data-wire={i}
              d={d}
              className={ACCENT_ROWS.includes(i % WIRE_ROWS) ? `${styles.wire} ${styles.accent}` : styles.wire}
            />
          ))}
        </g>
        <g>
          {FIRST_WIRES.flatMap((d, i) =>
            (["trail", "dot"] as const).map((kind) => {
              const timing = signalTiming(i, kind);
              return (
                <path
                  key={`${i}${kind}`}
                  data-wire={i}
                  d={d}
                  pathLength={100}
                  className={styles[kind]}
                  style={{ "--signal-duration": `${timing.duration}s`, "--signal-delay": `${timing.delay}s` } as CSSProperties}
                />
              );
            }),
          )}
        </g>
      </svg>
      {TILES.map((name, i) => {
        const pose = startPose(name);
        return (
          <div
            key={name}
            ref={(node) => {
              tiles.current[i] = node;
            }}
            className={`${styles.tile} ${styles[name]}`}
            style={{ transform: tileTransform(pose), "--bob": `${pose.bob}px` } as CSSProperties}
          >
            {DEPTH_LAYERS.map((layer) => (
              <span key={layer} className={styles.depth} style={{ "--layer": layer } as CSSProperties} />
            ))}
            <span className={styles.face}>{TILE_ART[name]}</span>
          </div>
        );
      })}
    </div>
  );
}
