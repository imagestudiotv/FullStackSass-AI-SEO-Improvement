import { describe, expect, it } from "vitest";

import { CLOSED, escapeTarget, headerReducer, type HeaderState } from "./marketing-header-state";

/** The header's menus open on a click and close the design's ways (marketing-header-state.ts). */
describe("the header's menus", () => {
  it("open on a click, close on a second click, and switch on the other button", () => {
    const features = headerReducer(CLOSED, { type: "toggle", menu: "features" });
    expect(features).toEqual({ open: "features", drawer: false });
    expect(headerReducer(features, { type: "toggle", menu: "features" })).toEqual(CLOSED);
    expect(headerReducer(features, { type: "toggle", menu: "integrations" })).toEqual({ open: "integrations", drawer: false });
  });

  it("never leave a menu and the phone menu open together", () => {
    const drawer = headerReducer(CLOSED, { type: "drawer" });
    expect(drawer).toEqual({ open: null, drawer: true });
    expect(headerReducer({ open: "features", drawer: false }, { type: "drawer" })).toEqual({ open: null, drawer: true });
    expect(headerReducer(drawer, { type: "toggle", menu: "integrations" })).toEqual({ open: "integrations", drawer: false });
    expect(headerReducer(drawer, { type: "drawer" })).toEqual(CLOSED);
  });

  it("all close at once (Escape, outside, a link, a new page), keeping the same state when nothing was open", () => {
    expect(headerReducer({ open: "integrations", drawer: false }, { type: "close" })).toEqual(CLOSED);
    expect(headerReducer({ open: null, drawer: true }, { type: "close" })).toEqual(CLOSED);
    const closed: HeaderState = { open: null, drawer: false };
    expect(headerReducer(closed, { type: "close" })).toBe(closed);
  });

  it("hand focus back to the open menu's button or the phone menu button after Escape", () => {
    expect(escapeTarget({ open: "features", drawer: false })).toBe("features");
    expect(escapeTarget({ open: null, drawer: true })).toBe("drawer");
    expect(escapeTarget(CLOSED)).toBeNull();
  });
});
