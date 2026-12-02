import { describe, expect, it } from "vitest";

import {
  AMBIENT,
  CLEARANCE,
  clearSpot,
  LANDED_AT,
  LANES_PER_SIDE,
  MOBILE_WIDTH,
  TILES,
  heroMotionFrame,
  heroMotionLayout,
  trackProgress,
  type Box,
} from "./hero-motion-layout";

/** A hero of this size with the real field in it (780 x 79 on a computer, nearly edge to edge on a phone) and its globe. */
function layout(width: number, height = 900, words: { text?: Box[]; top?: number } = {}) {
  const formWidth = Math.min(780, width - 38);
  const left = (width - formWidth) / 2;
  const field: Box = { left, right: left + formWidth, top: 420, bottom: 499 };
  const globe = { x: left + 36, y: 459.5 };
  const tileSizes = width < 700 ? [62, 49, 62, 62, 62, 49] : [115, 92, 115, 115, 115, 92];
  return heroMotionLayout({ width, height, field, globe, tileSizes, ambientSize: width < 700 ? 24 : 31, ...words });
}

/** The numbers of a path: M x y C x y x y x y. */
const numbers = (d: string) => (d.match(/-?[\d.]+/g) ?? []).map(Number);

describe("the hero's channel icons", () => {
  it("has the design's six tiles and fifteen small icons", () => {
    expect(TILES).toEqual(["google", "instagram", "linkedin", "ai", "youtube", "x"]);
    expect(AMBIENT).toHaveLength(15);
    const l = layout(1440);
    expect(l.tiles).toHaveLength(6);
    expect(l.ambient).toHaveLength(15);
  });

  it("starts every tile where the design puts it, on a computer and on a phone", () => {
    const desk = layout(1440, 900).tiles;
    expect(desk.map((t) => [Math.round(t.x), Math.round(t.y)])).toEqual([
      [245, 153],
      [94, 441],
      [346, 693],
      [1224, 198],
      [1339, 486],
      [1080, 729],
    ]);
    const phone = layout(390, 844).tiles;
    expect(390).toBeLessThan(MOBILE_WIDTH);
    expect(phone.map((t) => [Math.round(t.x), Math.round(t.y)])).toEqual([
      [70, 118],
      [43, 236],
      [90, 675],
      [320, 160],
      [343, 616],
      [281, 734],
    ]);
  });

  it("shows every tile at its start, tilted and full size, before any scroll", () => {
    const l = layout(1440);
    const frame = heroMotionFrame(l, 0);
    frame.tiles.forEach((place, i) => {
      expect(place.x + l.tiles[i].size / 2).toBeCloseTo(l.tiles[i].x);
      expect(place.y + l.tiles[i].size / 2).toBeCloseTo(l.tiles[i].y);
      expect(place.scale).toBe(1);
      expect(place.opacity).toBe(1);
      expect(place.rotate).toBe(l.tiles[i].angle);
    });
    expect(frame.landed).toBe(false);
    expect(frame.seed).toBe(0);
    expect(frame.wires).toBeCloseTo(0.45);
    // The small icons wait at the edges, either side.
    for (const icon of frame.ambient) expect(icon.opacity).toBeCloseTo(0.9);
  });

  it("brings every tile into the globe, small, upright and gone, then lands the field", () => {
    const l = layout(1440);
    for (const progress of [0.7, 0.85]) {
      const frame = heroMotionFrame(l, progress);
      frame.tiles.forEach((place, i) => {
        expect(place.x + l.tiles[i].size / 2).toBeCloseTo(l.target.x);
        expect(place.y + l.tiles[i].size / 2).toBeCloseTo(l.target.y);
        expect(place.scale).toBeCloseTo(0.14);
        expect(place.rotate).toBeCloseTo(0);
        expect(place.opacity).toBe(0);
      });
      expect(frame.landed).toBe(false);
    }
    const landed = heroMotionFrame(l, LANDED_AT);
    expect(landed.landed).toBe(true);
    expect(landed.wires).toBe(1);
    expect(landed.seed).toBe(0);
    for (const place of [...landed.tiles, ...landed.ambient]) expect(place.opacity).toBe(0);
  });

  it("moves along a curve, not a straight line, and the opposite tiles arrive in pairs", () => {
    const l = layout(1440);
    const half = heroMotionFrame(l, 0.25).tiles;
    // Google (top left) first heads out to its rail at the left edge before turning in.
    expect(half[0].x + l.tiles[0].size / 2).toBeLessThan(l.tiles[0].x);
    // Google and the AI sparkle (opposite, both first of their trio) are equally far along.
    const along = (i: number) => half[i].scale;
    expect(along(0)).toBeCloseTo(along(3));
    expect(along(1)).toBeCloseTo(along(4));
    // The second pair (Instagram and YouTube) sets off a little later: still bigger.
    expect(along(1)).toBeGreaterThan(along(0));
  });

  it("is the same on the way back up: scrolling up brings everything back", () => {
    const l = layout(1440);
    for (const progress of [0, 0.1, 0.3, 0.5, 0.8, 0.95]) {
      expect(heroMotionFrame(l, progress)).toEqual(heroMotionFrame(l, progress));
    }
    expect(heroMotionFrame(l, 0)).toEqual(heroMotionFrame(l, -0.5));
    expect(heroMotionFrame(l, 1)).toEqual(heroMotionFrame(l, 2));
    // Back at the top, every tile is where it started.
    const top = heroMotionFrame(l, 0);
    expect(top.tiles.every((t) => t.opacity === 1)).toBe(true);
  });

  it("flashes the orange globe only while the tiles merge, and brightens the wires before landing", () => {
    const l = layout(1440);
    expect(heroMotionFrame(l, 0.4).seed).toBe(0);
    expect(heroMotionFrame(l, 0.6).seed).toBeCloseTo(1);
    expect(heroMotionFrame(l, 0.75).seed).toBeLessThan(1);
    const wires = [0, 0.62, 0.7, 0.8, 0.88].map((p) => heroMotionFrame(l, p).wires);
    expect(wires).toEqual([...wires].sort((a, b) => a - b));
    expect(wires[0]).toBeCloseTo(0.45);
  });

  it("draws seven wires a side that end at the field's two ends", () => {
    for (const width of [1440, 1024, 390]) {
      const l = layout(width);
      expect(l.wires).toHaveLength(LANES_PER_SIDE * 2);
      const formWidth = Math.min(780, width - 38);
      const left = (width - formWidth) / 2;
      l.wires.forEach((wire, i) => {
        const n = numbers(wire.d);
        expect(n).toHaveLength(8);
        const leftSide = i < LANES_PER_SIDE;
        // From just past the hero's edge...
        expect(n[0]).toBeCloseTo(leftSide ? -4 : width + 4);
        // ...to just outside the field, at its middle.
        expect(n[6]).toBeCloseTo(leftSide ? left - 3 : left + formWidth + 3);
        expect(Math.abs(n[7] - 459.5)).toBeLessThanOrEqual(3);
        expect(wire.dots).toHaveLength(2);
        for (const dot of wire.dots) {
          expect(dot.seconds).toBeGreaterThan(0);
          expect(dot.begin).toBeLessThanOrEqual(0);
          expect(-dot.begin).toBeLessThan(dot.seconds);
        }
      });
      // The lanes either side of the middle are the accented ones.
      expect(l.wires.filter((w) => w.accent)).toHaveLength(4);
    }
  });

  it("measures progress through the pinned scroll, clamped", () => {
    expect(trackProgress(0, 48, 945)).toBe(0);
    expect(trackProgress(48, 48, 945)).toBe(0);
    expect(trackProgress(48 + 472.5, 48, 945)).toBeCloseTo(0.5);
    expect(trackProgress(5000, 48, 945)).toBe(1);
    expect(trackProgress(100, 0, 0)).toBe(1);
  });

  it("keeps the design's places when nothing is in the way", () => {
    const l = layout(1440, 900, { text: [], top: 75 });
    expect(l.tiles.every((t) => t.fit === 1)).toBe(true);
    expect(l.ambient.every((a) => a.shown)).toBe(true);
    expect(Math.round(l.tiles[0].y)).toBe(153);
  });

  it("moves a tile that would rest on a word or button to the nearest clear place, never onto the field", () => {
    // A phone (390 x 844, 2026-12-02 check): "Join with Google" right where LinkedIn starts, the benefits above it.
    const button: Box = { left: 54, top: 650, right: 200, bottom: 700 };
    const benefits: Box = { left: 80, top: 600, right: 320, bottom: 640 };
    const l = layout(390, 844, { text: [button, benefits], top: 66 });
    const linkedin = l.tiles[2];
    const half = (62 * 1.22 * linkedin.fit) / 2;
    expect(linkedin.fit).toBeGreaterThan(0);
    for (const box of [button, benefits]) {
      const apart = linkedin.y - half >= box.bottom + CLEARANCE || linkedin.y + half <= box.top - CLEARANCE;
      expect(apart, JSON.stringify(box)).toBe(true);
    }
    expect(linkedin.y + half).toBeLessThanOrEqual(844);
    // Below the button, where there is room, rather than up across the field.
    expect(linkedin.y).toBeGreaterThan(button.bottom);
    // And no two tiles pile up on each other when they move.
    const shown = l.tiles.filter((t) => t.fit > 0);
    for (const [i, a] of shown.entries()) {
      for (const b of shown.slice(i + 1)) {
        const reach = (a.size * a.fit + b.size * b.fit) * 0.61;
        expect(Math.abs(a.x - b.x) >= reach || Math.abs(a.y - b.y) >= reach).toBe(true);
      }
    }
  });

  it("makes a tile smaller where a phone has no full-size room, and leaves it out where it has none", () => {
    expect(clearSpot({ x: 50, y: 100, size: 80, obstacles: [], top: 60, bottom: 130 })).toBeNull();
    expect(clearSpot({ x: 50, y: 100, size: 80, obstacles: [], top: 60, bottom: 130, scales: [1, 0.85, 0.7] })).toEqual({ y: 96, scale: 0.85 });
    // Words fill the whole column: no place at all.
    const wall: Box = { left: 0, top: 0, right: 400, bottom: 900 };
    const l = layout(390, 844, { text: [wall] });
    expect(l.tiles.every((t) => t.fit === 0)).toBe(true);
    expect(heroMotionFrame(l, 0).tiles.every((t) => t.opacity === 0)).toBe(true);
  });

  it("keeps the small icons off the words, near their own lane, or leaves them out", () => {
    // A long last line reaching the right edge just above the field (Romanian: "... clienți.").
    const line: Box = { left: 19, top: 395, right: 371, bottom: 414 };
    const l = layout(390, 844, { text: [line], top: 66 });
    for (const icon of l.ambient) {
      if (!icon.shown) continue;
      const half = icon.size / 2;
      const clear = icon.y - half >= line.bottom + CLEARANCE || icon.y + half <= line.top - CLEARANCE || icon.x + half <= line.left - CLEARANCE || icon.x - half >= line.right + CLEARANCE;
      expect(clear).toBe(true);
      expect(Math.abs(icon.y - (459.5 + icon.lane * 15.6))).toBeLessThanOrEqual(Math.max(15.6 * 1.5, 24));
    }
    const hidden = heroMotionFrame(l, 0).ambient.filter((_, i) => !l.ambient[i].shown);
    expect(hidden.every((icon) => icon.opacity === 0)).toBe(true);
  });
});
