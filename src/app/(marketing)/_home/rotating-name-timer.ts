/** How long each name stays (the design's 2.6 seconds). */
export const NAME_EVERY_MS = 2600;

type Reduced = Pick<MediaQueryList, "matches" | "addEventListener" | "removeEventListener">;

/**
 * The timer behind the hero title's changing name: calls `next` every 2.6
 * seconds, and stands still while the pointer is on the name, while the tab
 * is hidden and for a visitor who asked for less motion. Afterwards the name
 * shown gets its full time again, as in the design.
 *
 * Kept apart from the component so it can be tested without a browser.
 * Returns the clean-up.
 */
export function rotateNames({ box, page, reduced, next }: { box: EventTarget; page: EventTarget & { hidden: boolean }; reduced: Reduced; next: () => void }): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  let hovered = false;

  const restart = () => {
    clearInterval(timer);
    timer = hovered || page.hidden || reduced.matches ? undefined : setInterval(next, NAME_EVERY_MS);
  };
  const enter = () => {
    hovered = true;
    restart();
  };
  const leave = () => {
    hovered = false;
    restart();
  };

  box.addEventListener("mouseenter", enter);
  box.addEventListener("mouseleave", leave);
  page.addEventListener("visibilitychange", restart);
  reduced.addEventListener("change", restart);
  restart();

  return () => {
    clearInterval(timer);
    box.removeEventListener("mouseenter", enter);
    box.removeEventListener("mouseleave", leave);
    page.removeEventListener("visibilitychange", restart);
    reduced.removeEventListener("change", restart);
  };
}
