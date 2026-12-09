/**
 * What the public header has open (components/marketing-nav.tsx), as plain
 * functions so the rules are tested without a browser.
 *
 * The 2026-12-08 design (repget-step-34-graphite-backlink.html, openMega):
 * Features and Integrations open on a CLICK, never on hover. Clicking the
 * open one closes it; clicking the other switches to it. One menu at most,
 * and never a menu and the phone menu together. Escape, a click outside the
 * header, focus leaving it, a link inside it, a new page and crossing the
 * phone breakpoint close everything.
 */

export type MenuId = "features" | "integrations";

export type HeaderState = { open: MenuId | null; drawer: boolean };

export type HeaderAction =
  /** A Features or Integrations button was pressed. */
  | { type: "toggle"; menu: MenuId }
  /** The phone menu button was pressed. */
  | { type: "drawer" }
  /** Escape, outside, a link, a new page, the breakpoint. */
  | { type: "close" };

export const CLOSED: HeaderState = { open: null, drawer: false };

export function headerReducer(state: HeaderState, action: HeaderAction): HeaderState {
  switch (action.type) {
    case "toggle":
      return { open: state.open === action.menu ? null : action.menu, drawer: false };
    case "drawer":
      return { open: null, drawer: !state.drawer };
    case "close":
      return state.open === null && !state.drawer ? state : CLOSED;
  }
}

/** Where focus goes back after Escape, when it was inside the header: the open menu's button, or the phone menu button. */
export function escapeTarget(state: HeaderState): MenuId | "drawer" | null {
  if (state.open) return state.open;
  if (state.drawer) return "drawer";
  return null;
}
