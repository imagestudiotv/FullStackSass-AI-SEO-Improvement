import { describe, expect, it } from "vitest";

import { DEFAULT_BRAND, luminance } from "./detect/brand";
import { FIND_SPOT, injectionScript, LIVE_LOOK, markerScript, previewSpecSchema } from "./templates";

/**
 * Where the new section and the "missing here" box land on a customer's page
 * (18 Dec: on a page whose main area is a CSS grid they were squeezed into one
 * column). The browser functions run here against small stand-ins for the
 * page's boxes; the real layouts were checked in a local browser.
 */

type Css = Partial<Record<"display" | "flexDirection" | "flexWrap" | "paddingLeft" | "paddingRight" | "marginLeft" | "marginRight" | "maxWidth", string>>;
type Fake = {
  css: Css;
  parentElement: Fake | null;
  parentNode: Fake | null;
  clientWidth: number;
  rect: { width: number; left: number; right: number };
  style: { values: Record<string, string>; setProperty: (name: string, value: string) => void; removeProperty: (name: string) => void };
  getBoundingClientRect: () => { width: number; left: number; right: number };
};

function fake(css: Css, width: number, parent: Fake | null = null): Fake {
  const values: Record<string, string> = {};
  const node: Fake = {
    css: { display: "block", flexDirection: "row", flexWrap: "nowrap", paddingLeft: "0px", paddingRight: "0px", marginLeft: "0px", marginRight: "0px", maxWidth: "none", ...css },
    parentElement: parent,
    parentNode: parent,
    clientWidth: width,
    rect: { width, left: 0, right: width },
    style: { values, setProperty: (name, value) => void (values[name] = value), removeProperty: (name) => void delete values[name] },
    getBoundingClientRect: () => node.rect,
  };
  return node;
}

const VIEWPORT = 1440;
function browser() {
  const run = new Function("getComputedStyle", "document", "window", `${FIND_SPOT}\nreturn { fit: rgpFit, fills: rgpFills };`);
  return run((node: Fake) => node.css, { documentElement: { clientWidth: VIEWPORT } }, { innerWidth: VIEWPORT }) as {
    fit: (el: Fake, parent: Fake) => boolean;
    fills: (el: Fake) => boolean;
  };
}

describe("the new section takes the full width of the content (18 Dec)", () => {
  const { fit, fills } = browser();

  it("stays in a grid, a multi-column box and a plain page: they can give it a full row", () => {
    for (const display of ["grid", "inline-grid", "block", "flow-root", "table-cell"]) {
      const parent = fake({ display }, 1200);
      expect(fit(fake({}, 1200, parent), parent)).toBe(true);
    }
  });

  it("takes a line of its own in a flex row that wraps, and leaves one that does not", () => {
    const wraps = fake({ display: "flex", flexWrap: "wrap" }, 1200);
    const el = fake({}, 1200, wraps);
    expect(fit(el, wraps)).toBe(true);
    expect(el.style.values.flex).toBe("0 0 100%");
    const row = fake({ display: "flex", flexWrap: "nowrap" }, 1200);
    expect(fit(el, row)).toBe(false);
    // Moved on to a plain box, it does not keep the flex size it had.
    expect(fit(el, fake({ display: "block" }, 1200))).toBe(true);
    expect(el.style.values.flex).toBeUndefined();
    const column = fake({ display: "flex", flexDirection: "column" }, 1200);
    expect(fit(el, column)).toBe(true);
    expect(el.style.values.flex).toBeUndefined();
  });

  it("leaves a table, whose rows it cannot join", () => {
    for (const display of ["table", "table-row", "table-row-group"]) expect(fit(fake({}, 900), fake({ display }, 900))).toBe(false);
  });

  it("counts as squeezed when narrower than its container, whatever CSS was meant to widen it", () => {
    const grid = fake({ display: "grid" }, 1200);
    const el = fake({}, 1200, grid);
    expect(fills(el)).toBe(true);
    // One of three columns: a grid without columns of its own, or a browser without column-span.
    el.rect = { width: 384, left: 120, right: 504 };
    expect(fills(el)).toBe(false);
  });

  it("is not squeezed when its own margins centre it (the 'missing here' box)", () => {
    const main = fake({ paddingLeft: "16px", paddingRight: "16px" }, 1272);
    const box = fake({ marginLeft: "60px", marginRight: "60px" }, 1120, main);
    box.rect = { width: 1120, left: 76, right: 1196 };
    expect(fills(box)).toBe(true);
    // In a grid the browser reports centring margins as 0px: its own max-width counts then.
    const grid = fake({ display: "grid", paddingLeft: "16px", paddingRight: "16px" }, 1272);
    const spanned = fake({ maxWidth: "1120px" }, 1120, grid);
    spanned.rect = { width: 1120, left: 160, right: 1280 };
    expect(fills(spanned)).toBe(true);
    spanned.rect = { width: 400, left: 160, right: 560 };
    expect(fills(spanned)).toBe(false);
  });

  it("still leaves a container narrower than 60% of the screen, as before", () => {
    const narrow = fake({}, 700);
    expect(fills(fake({}, 700, narrow))).toBe(false);
  });

  it("looks through a wrapper that draws no box of its own", () => {
    const grid = fake({ display: "flex", flexWrap: "nowrap" }, 1200);
    const wrapper = fake({ display: "contents" }, 0, grid);
    expect(fit(fake({}, 1200, wrapper), wrapper)).toBe(false);
  });

  it("is placed with every rule that keeps it out of one column, and measured again while the picture is waited for", () => {
    const spec = previewSpecSchema.parse({ template: "faq", title: "Questions", items: [{ title: "One", text: "Answer" }] });
    for (const script of [injectionScript(spec, DEFAULT_BRAND, { ribbon: "Preview", exampleReviews: "Example" }), markerScript(spec, "Missing here", "#0f766e")]) {
      for (const rule of ["s('grid-column','1 / -1')", "s('column-span','all')", "s('clear','both')", "'flex','0 0 100%'", "el.rgpWide=rgpFills(el)", "!rgpFills(el)"]) expect(script).toContain(rule);
      expect(() => new Function(script)).not.toThrow();
    }
  });
});

describe("the 'missing here' words can be read (18 Dec)", () => {
  const look = new Function("document", "getComputedStyle", `${LIVE_LOOK}\nreturn rgpLook();`)({ querySelectorAll: () => [], body: {} }, () => ({ fontFamily: "" })) as { ink: (hex: string) => string };
  const contrastOnWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

  it("reach 4.5:1 on the box's white, in a darker shade of the brand's own colour when it is pale", () => {
    for (const brand of ["#f5c542", "#ffffff", "#14b8a6", "#ccc4a7", "#7dd3fc", "#0f766e", "#111827"]) {
      expect(contrastOnWhite(look.ink(brand))).toBeGreaterThanOrEqual(4.5);
    }
    expect(look.ink("#0f766e")).toBe("#0f766e");
  });

  it("sit on a solid white box, so the contrast does not depend on the page behind it", () => {
    const mark = markerScript(previewSpecSchema.parse({ template: "faq", title: "Questions" }), "Missing here", "#f5c542");
    expect(mark).toContain("background:#fff;");
    expect(mark).not.toContain("rgba(255,255,255,.65)");
    expect(mark).toContain("box.style.color=look.ink(edge)");
  });
});
