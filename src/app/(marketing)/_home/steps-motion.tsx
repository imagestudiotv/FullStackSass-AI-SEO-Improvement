"use client";

import { useEffect, useRef } from "react";

import {
  FRESH_WHEEL,
  canPin,
  pinnedState,
  railState,
  setupTravel,
  shortDesktopState,
  wheelStep,
  type StepState,
} from "./steps-scroll";

/**
 * Drives "Be ready before your next coffee." (sections/steps.tsx) with the
 * rules of steps-scroll.ts: pins the section on a desktop that has the room,
 * fills the rail, marks the active and completed steps, and moves one step
 * per wheel gesture while pinned.
 *
 * It reads the markup through data attributes, so the section stays a server
 * component: `[data-setup-scene]` (gets `data-pinned`, `--setup-*`),
 * `[data-setup-stage]`, `[data-setup-flow]`, `[data-setup-rail]`,
 * `[data-setup-step]` (gets `data-active` / `data-complete`, aria-current) and
 * `[data-setup-number]`. Without JavaScript the section is a plain one with
 * step 1 highlighted, as the server drew it.
 */
export function StepsMotion() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const scene = ref.current?.closest<HTMLElement>("[data-setup-scene]");
    const stage = scene?.querySelector<HTMLElement>("[data-setup-stage]");
    const flow = scene?.querySelector<HTMLElement>("[data-setup-flow]");
    const rail = scene?.querySelector<HTMLElement>("[data-setup-rail]");
    if (!scene || !stage || !flow || !rail) return;
    const cards = Array.from(scene.querySelectorAll<HTMLElement>("[data-setup-step]"));
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let pinned = false;
    let pinTop = 72;
    let travel = 360;

    // The site header is the page's first <header> (marketing-nav.tsx); the section pins just under it.
    const header = () => document.querySelector<HTMLElement>("header");

    const draw = () => {
      frame = 0;
      const reduced = motion.matches;
      pinTop = Math.max(0, Math.ceil(header()?.getBoundingClientRect().bottom ?? 72));
      const stageHeight = Math.ceil(stage.getBoundingClientRect().height);
      const desktop = window.innerWidth > 800;
      travel = setupTravel(window.innerHeight);
      pinned = canPin({ width: window.innerWidth, viewportHeight: window.innerHeight, pinTop, stageHeight, reduced });
      scene.style.setProperty("--setup-pin-top", `${pinTop}px`);
      scene.style.setProperty("--setup-stage-h", `${stageHeight}px`);
      scene.style.setProperty("--setup-travel", `${travel}px`);
      if (pinned) scene.dataset.pinned = "";
      else delete scene.dataset.pinned;

      let state: StepState;
      if (reduced) state = { progress: 1, active: -1 };
      else if (pinned) state = pinnedState(scene.getBoundingClientRect().top, pinTop, travel);
      else if (!desktop) {
        const points = cards.map((card) => {
          const r = (card.querySelector("[data-setup-number]") ?? card).getBoundingClientRect();
          return r.top + r.height / 2;
        }) as [number, number, number];
        state = railState(points, window.innerHeight);
        rail.style.bottom = `${Math.max(0, Math.round(flow.getBoundingClientRect().bottom - points[2]))}px`;
      } else {
        const r = stage.getBoundingClientRect();
        state = shortDesktopState(r.top, r.height, window.innerHeight);
      }
      if (desktop) rail.style.bottom = "";

      scene.style.setProperty("--setup-progress", `${(state.progress * 100).toFixed(2)}%`);
      scene.dataset.activeStep = String(state.active + 1);
      cards.forEach((card, i) => {
        const active = i === state.active;
        if (active) {
          card.dataset.active = "";
          card.setAttribute("aria-current", "step");
        } else {
          delete card.dataset.active;
          card.removeAttribute("aria-current");
        }
        if (reduced || i < state.active) card.dataset.complete = "";
        else delete card.dataset.complete;
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    let memory = FRESH_WHEEL;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.deltaY === 0) return;
      if (!pinned || motion.matches || document.body.style.overflow === "hidden") return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const start = window.scrollY + scene.getBoundingClientRect().top - pinTop;
      const step = wheelStep(memory, { now: performance.now(), deltaY: e.deltaY * unit, y: window.scrollY, start, travel });
      memory = step.memory;
      const decision = step.decision;
      if (decision.kind === "pass") return;
      e.preventDefault();
      if (decision.kind === "go") {
        window.scrollTo({ top: decision.top, behavior: "instant" });
        schedule();
      }
    };

    const resized = new ResizeObserver(schedule);
    resized.observe(stage);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: false });
    motion.addEventListener("change", schedule);
    void document.fonts?.ready.then(schedule);
    schedule();

    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("wheel", onWheel);
      motion.removeEventListener("change", schedule);
      delete scene.dataset.pinned;
    };
  }, []);

  return <span ref={ref} hidden />;
}
