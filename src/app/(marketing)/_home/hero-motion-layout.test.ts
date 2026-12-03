import { describe, expect, it } from "vitest";

import {
  AMBIENT,
  LANDED_AT,
  LANES_PER_SIDE,
  MOBILE_WIDTH,
  TILES,
  heroMotionFrame,
  heroMotionLayout,
  heroMotionProgress,
  trackProgress,
  type Box,
} from "./hero-motion-layout";

/** A hero of this size with the real field in it (780 x 79 on a computer, nearly edge to edge on a phone) and its globe. */
function layout(width: number, height = 900) {
  const formWidth = Math.min(780, width - 38);
  const left = (width - formWidth) / 2;
  const field: Box = { left, right: left + formWidth, top: 420, bottom: 499 };
  const globe = { x: left + 36, y: 459.5 };
  const tileSizes = width < 700 ? [62, 49, 62, 62, 62, 49] : [115, 92, 115, 115, 115, 92];
  return heroMotionLayout({ width, height, field, globe, tileSizes, ambientSize: width < 700 ? 24 : 31 });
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

  it("always shows every tile and small icon at the design's place, full size, whatever the window (2 Dec: a 1600x770 window hid them all)", () => {
    for (const [width, height] of [[1600, 770], [1440, 900], [1280, 640], [1024, 700], [390, 844], [360, 640]] as const) {
      const l = layout(width, height);
      const starts = width < MOBILE_WIDTH
        ? [[0.18, 0.14], [0.11, 0.28], [0.23, 0.8], [0.82, 0.19], [0.88, 0.73], [0.72, 0.87]]
        : [[0.17, 0.17], [0.065, 0.49], [0.24, 0.77], [0.85, 0.22], [0.93, 0.54], [0.75, 0.81]];
      l.tiles.forEach((tile, i) => {
        expect(tile.fit).toBe(1);
        expect(tile.x).toBeCloseTo(starts[i][0] * width);
        expect(tile.y).toBeCloseTo(starts[i][1] * height);
      });
      expect(l.ambient.every((icon) => icon.shown)).toBe(true);
      const top = heroMotionFrame(l, 0);
      expect(top.tiles.every((t) => t.opacity === 1 && t.scale === 1), `${width}x${height}`).toBe(true);
      expect(top.ambient.every((icon) => icon.opacity > 0.89), `${width}x${height}`).toBe(true);
    }
  });

  describe("under reduced motion (owner, 3 Dec 2026: the icons stand still at their starts)", () => {
    const at = (still: boolean, inUse: boolean, scrollY: number) =>
      heroMotionProgress({ still, inUse, scrollY, trackTop: 48, distance: 945 });

    it("draws frame 0 whatever the scroll, and whether or not the field is in use", () => {
      for (const [width, height] of [[1600, 770], [1440, 900], [390, 844]] as const) {
        const l = layout(width, height);
        const start = heroMotionFrame(l, 0);
        for (const scrollY of [0, 48, 300, 520, 900, 1200, 5000]) {
          for (const inUse of [false, true]) {
            expect(at(true, inUse, scrollY)).toBe(0);
            expect(heroMotionFrame(l, at(true, inUse, scrollY))).toEqual(start);
          }
        }
      }
    });

    it("never lands the field and never flashes the orange globe", () => {
      const l = layout(1440);
      for (const scrollY of [0, 520, 5000]) {
        for (const inUse of [false, true]) {
          const frame = heroMotionFrame(l, at(true, inUse, scrollY));
          expect(frame.landed).toBe(false);
          expect(frame.seed).toBe(0);
          expect(frame.wires).toBeCloseTo(0.45);
        }
      }
    });

    it("shows all six tiles full size and tilted, and all fifteen small icons, at their starts", () => {
      const l = layout(1440);
      const frame = heroMotionFrame(l, at(true, true, 5000));
      expect(frame.tiles).toHaveLength(6);
      expect(frame.ambient).toHaveLength(15);
      frame.tiles.forEach((place, i) => {
        expect(place.x + l.tiles[i].size / 2).toBeCloseTo(l.tiles[i].x);
        expect(place.y + l.tiles[i].size / 2).toBeCloseTo(l.tiles[i].y);
        expect(place.opacity).toBe(1);
        expect(place.scale).toBe(1);
        expect(place.rotate).toBe(l.tiles[i].angle);
      });
      frame.ambient.forEach((place, i) => {
        expect(place.x + l.ambient[i].size / 2).toBeCloseTo(l.ambient[i].x);
        expect(place.y + l.ambient[i].size / 2).toBeCloseTo(l.ambient[i].y);
        expect(place.opacity).toBeCloseTo(0.9);
        expect(place.scale).toBe(1);
      });
    });

    it("with motion, the scroll drives the icons and the field in use holds them landed, as before", () => {
      expect(at(false, false, 0)).toBe(0);
      expect(at(false, false, 48 + 472.5)).toBeCloseTo(0.5);
      expect(at(false, false, 5000)).toBe(1);
      expect(at(false, true, 0)).toBe(1);
      expect(heroMotionFrame(layout(1440), at(false, true, 0)).landed).toBe(true);
    });
  });
});
