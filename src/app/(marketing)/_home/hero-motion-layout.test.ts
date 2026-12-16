import { describe, expect, it } from "vitest";

import {
  DOCK_GROUPS,
  FLIGHTS,
  TILES,
  dockSlots,
  heroScrollPlan,
  heroScrollState,
  heroWires,
  signalTiming,
  startPose,
  tilePoses,
  type HeroGeometry,
} from "./hero-motion-layout";

/**
 * The hero's channel tiles, step-34 design: the scroll plan (pin, flight,
 * hold), the docking 3 + 3 beside the field (above it on a phone) and the
 * wires ending at the field's edges.
 */

/** A 1440px desktop hero with a 780px field in the middle and the six tiles where CSS puts them. */
const desktop: HeroGeometry = {
  width: 1440,
  height: 820,
  form: { left: 330, right: 1110, top: 470, height: 79 },
  tiles: {
    instagram: { x: 230, y: 40, size: 245 },
    youtube: { x: 1350, y: 90, size: 250 },
    google: { x: 30, y: 450, size: 259 },
    chatgpt: { x: 1420, y: 500, size: 259 },
    linkedin: { x: 400, y: 900, size: 245 },
    x: { x: 1150, y: 880, size: 245 },
  },
};

/**
 * A 390px phone: all six tiles, 45px, in an arc above the headline as the
 * phone CSS places them (client, 2026-12-12: only two showed), the field
 * nearly filling the width.
 */
const phone: HeroGeometry = {
  width: 390,
  height: 760,
  form: { left: 19, right: 371, top: 420, height: 59 },
  tiles: {
    google: { x: 30, y: 52, size: 45 },
    instagram: { x: 91, y: 35, size: 45 },
    linkedin: { x: 151, y: 24, size: 45 },
    chatgpt: { x: 360, y: 52, size: 45 },
    youtube: { x: 299, y: 35, size: 45 },
    x: { x: 239, y: 24, size: 45 },
  },
};

/** The same at 360px and 430px, the narrowest and widest phones the arc is drawn for. */
const phoneAt = (width: number): HeroGeometry => {
  const size = Math.min(50, Math.max(40, width * 0.115));
  const at = (fraction: number, top: number, right: boolean) => {
    const left = right ? width - width * fraction - size : width * fraction;
    return { x: left + size / 2, y: top + size / 2, size };
  };
  return {
    width,
    height: 760,
    form: { left: 19, right: width - 19, top: 420, height: 59 },
    tiles: {
      google: at(0.02, 30, false),
      instagram: at(0.175, 13, false),
      linkedin: at(0.33, 2, false),
      chatgpt: at(0.02, 30, true),
      youtube: at(0.175, 13, true),
      x: at(0.33, 2, true),
    },
  };
};

describe("the hero's scroll plan", () => {
  const base = { sceneTop: 74, formMiddle: 510, formHeight: 79, headerHeight: 74, viewport: 900, reduced: false };

  it("pins once the field has risen to about the middle of the window, then flies and holds", () => {
    const plan = heroScrollPlan(base);
    // The field starts at 584px; it rises until about 49% of the window (441px).
    expect(plan.travel).toBe(143);
    expect(plan.pinTop).toBe(74 - 143);
    expect(plan.motionTravel).toBe(143 + 540);
    expect(plan.hold).toBe(588);
    expect(plan.holdDistance).toBe(plan.hold + plan.motionTravel - plan.travel);
  });

  it("never travels less than 35px or more than 420px", () => {
    expect(heroScrollPlan({ ...base, formMiddle: 2000 }).travel).toBe(420);
    expect(heroScrollPlan({ ...base, formMiddle: 60 }).travel).toBe(35);
  });

  it("adds no scroll and never pins under reduced motion", () => {
    const plan = heroScrollPlan({ ...base, reduced: true });
    expect(plan.hold).toBe(0);
    expect(plan.holdDistance).toBe(0);
    expect(heroScrollState(5000, plan, true)).toEqual({ progress: 0, holding: false, docked: false });
  });

  it("flies over the motion travel, docks at its end and holds for the hold", () => {
    const plan = heroScrollPlan(base);
    expect(heroScrollState(0, plan, false)).toEqual({ progress: 0, holding: false, docked: false });
    expect(heroScrollState(plan.motionTravel / 2, plan, false).progress).toBeCloseTo(0.5);
    expect(heroScrollState(plan.motionTravel, plan, false)).toEqual({ progress: 1, holding: true, docked: true });
    expect(heroScrollState(plan.motionTravel + plan.hold - 1, plan, false).holding).toBe(true);
    // Past the hold the scene scrolls away, still docked.
    expect(heroScrollState(plan.motionTravel + plan.hold, plan, false)).toEqual({ progress: 1, holding: false, docked: true });
  });
});

describe("the six tiles", () => {
  it("starts every tile where CSS puts it, turned as the design starts it", () => {
    const poses = tilePoses(desktop, 0, false);
    for (const name of TILES) {
      const pose = poses[name]!;
      expect(pose.dx).toBeCloseTo(0);
      expect(pose.dy).toBeCloseTo(0);
      expect(pose.scale).toBe(1);
      expect([pose.rx, pose.ry, pose.rz]).toEqual([...FLIGHTS[name].start]);
      expect(startPose(name)).toMatchObject({ dx: 0, dy: 0, scale: 1, rx: FLIGHTS[name].start[0] });
    }
  });

  it("docks three on the left and three on the right of the field, flat and 46px, Google and ChatGPT closest", () => {
    const [left, right] = dockSlots(desktop);
    expect(left.slots.map((s) => s.name)).toEqual([...DOCK_GROUPS[0]]);
    expect(right.slots.map((s) => s.name)).toEqual([...DOCK_GROUPS[1]]);
    expect(left.size).toBe(46);
    expect(left.above).toBe(false);
    const middle = desktop.form.top + desktop.form.height / 2;
    // Beside the field, outside it, on its middle line.
    expect(left.slots.every((s) => s.x < desktop.form.left && s.y === middle)).toBe(true);
    expect(right.slots.every((s) => s.x > desktop.form.right && s.y === middle)).toBe(true);
    expect(left.slots[0].x).toBe(desktop.form.left - 10 - 23);
    expect(right.slots[0].x).toBe(desktop.form.right + 10 + 23);

    const poses = tilePoses(desktop, 1, false);
    for (const side of [left, right]) {
      for (const slot of side.slots) {
        const tile = desktop.tiles[slot.name]!;
        const pose = poses[slot.name]!;
        expect(tile.x + pose.dx).toBeCloseTo(slot.x);
        expect(tile.y + pose.dy).toBeCloseTo(slot.y);
        expect(tile.size * pose.scale).toBeCloseTo(46);
        expect([pose.rx, pose.ry, pose.rz].map((a) => Math.abs(a))).toEqual([0, 0, 0]);
        expect(pose.bob).toBe(0);
      }
    }
  });

  it("moves continuously: no jump where the fly-through hands over to the docking", () => {
    const before = tilePoses(desktop, 0.7599, false);
    const after = tilePoses(desktop, 0.7601, false);
    for (const name of TILES) {
      expect(Math.abs(before[name]!.dx - after[name]!.dx)).toBeLessThan(2);
      expect(Math.abs(before[name]!.dy - after[name]!.dy)).toBeLessThan(2);
    }
  });

  it("leaves no tile on a phone once docked: gone before it is small, back when scrolling up (Daniel, 2026-12-15)", () => {
    for (const geom of [phoneAt(360), phone, phoneAt(430)]) {
      const at = (progress: number) => Object.values(tilePoses(geom, progress, false));
      // The start and the whole fly-through are untouched.
      for (const progress of [0, 0.3, 0.6, 0.76]) for (const pose of at(progress)) expect(pose.opacity).toBe(1);
      // Docked, and well before: nothing to see.
      for (const progress of [0.9, 0.95, 1]) for (const pose of at(progress)) expect(pose.opacity).toBe(0);
      // Fading, never jumping.
      for (let p = 0.76; p < 0.9; p += 0.01) {
        const [now, next] = [at(p)[0].opacity, at(p + 0.01)[0].opacity];
        expect(next).toBeLessThanOrEqual(now);
        expect(now - next).toBeLessThan(0.2);
      }
    }
  });

  it("keeps every tile fully shown beside the field on a computer", () => {
    for (const progress of [0, 0.5, 0.8, 0.9, 1]) for (const pose of Object.values(tilePoses(desktop, progress, false))) expect(pose.opacity).toBe(1);
  });

  it("aims all six above the field on a phone, three a side, inside its width and apart", () => {
    const [left, right] = dockSlots(phone);
    expect(left.above).toBe(true);
    expect(right.above).toBe(true);
    expect(left.size).toBeLessThanOrEqual(24);
    expect(left.slots.map((s) => s.name)).toEqual([...DOCK_GROUPS[0]]);
    expect(right.slots.map((s) => s.name)).toEqual([...DOCK_GROUPS[1]]);
    for (const side of [left, right]) {
      for (const slot of side.slots) {
        expect(slot.x - side.size / 2).toBeGreaterThan(phone.form.left);
        expect(slot.x + side.size / 2).toBeLessThan(phone.form.right);
        // Above the field, not on it.
        expect(slot.y + side.size / 2).toBeLessThan(phone.form.top);
      }
    }
    // The two sides never meet in the middle.
    expect(Math.max(...left.slots.map((s) => s.x)) + left.size / 2).toBeLessThan(Math.min(...right.slots.map((s) => s.x)) - right.size / 2);
    const poses = tilePoses(phone, 1, false);
    expect(Object.keys(poses).sort()).toEqual([...TILES].sort());
    for (const side of [left, right]) {
      for (const slot of side.slots) {
        const tile = phone.tiles[slot.name]!;
        expect(tile.x + poses[slot.name]!.dx).toBeCloseTo(slot.x);
        expect(tile.y + poses[slot.name]!.dy).toBeCloseTo(slot.y);
        expect(tile.size * poses[slot.name]!.scale).toBeCloseTo(side.size);
      }
    }
  });

  it.each([360, 390, 430])("at %ipx starts the six apart, symmetric and clear of the headline below", (width) => {
    const geom = phoneAt(width);
    const tiles = TILES.map((name) => ({ name, ...geom.tiles[name]! }));
    // Turned as they start, a tile's box is at most about 1.28x its size (a 20-30 degree turn).
    for (const a of tiles) {
      for (const b of tiles) {
        if (a.name >= b.name) continue;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(Math.max(a.size, b.size) * 1.2);
      }
      // Within the hero's 96px top padding (the positioning line starts there), with the hover's 5px.
      expect(a.y + (a.size * 1.28) / 2 + 5).toBeLessThan(96);
      expect(a.x - a.size / 2).toBeGreaterThanOrEqual(0);
      expect(a.x + a.size / 2).toBeLessThanOrEqual(width);
    }
    // Mirror images: left and right at the same heights, the same distance from the edges.
    for (const [l, r] of [["google", "chatgpt"], ["instagram", "youtube"], ["linkedin", "x"]] as const) {
      expect(geom.tiles[l]!.y).toBe(geom.tiles[r]!.y);
      expect(geom.tiles[l]!.x).toBeCloseTo(width - geom.tiles[r]!.x);
    }
  });

  it("flies a side's three tiles on a phone through different points, so they never pass through each other", () => {
    for (const progress of [0.3, 0.5, 0.76, 0.9]) {
      const poses = tilePoses(phone, progress, false);
      for (const group of DOCK_GROUPS) {
        const centres = group.map((name) => ({ x: phone.tiles[name]!.x + poses[name]!.dx, y: phone.tiles[name]!.y + poses[name]!.dy }));
        for (let i = 0; i < centres.length; i++) {
          for (let j = i + 1; j < centres.length; j++) {
            expect(Math.hypot(centres[i].x - centres[j].x, centres[i].y - centres[j].y)).toBeGreaterThan(20);
          }
        }
      }
    }
  });

  it("keeps every tile still in its first pose under reduced motion", () => {
    const poses = tilePoses(desktop, 1, true);
    for (const name of TILES) expect(poses[name]).toEqual({ ...startPose(name), bob: 0 });
  });
});

describe("the wires", () => {
  it("draws seven a side, each ending on the field's edge at its middle", () => {
    const wires = heroWires(desktop);
    expect(wires).toHaveLength(14);
    const ly = ((desktop.form.top + desktop.form.height / 2) / desktop.height) * 800;
    const lx = (desktop.form.left / desktop.width) * 1600;
    const rx = (desktop.form.right / desktop.width) * 1600;
    expect(wires[0].startsWith("M0 ")).toBe(true);
    expect(wires[0].endsWith(`${Number(lx.toFixed(1))} ${Number(ly.toFixed(1))}`)).toBe(true);
    expect(wires[7].startsWith("M1600 ")).toBe(true);
    expect(wires[13].endsWith(`${Number(rx.toFixed(1))} ${Number(ly.toFixed(1))}`)).toBe(true);
  });

  it("starts with the design's own drawing before anything is measured", () => {
    expect(heroWires(null)[3]).toBe("M0 529 C 150.4 529, 310.2 529, 470 529");
  });

  it("gives each signal the design's loop time and a staggered start", () => {
    expect(signalTiming(0, "dot")).toEqual({ duration: 3, delay: -0.42 });
    expect(signalTiming(0, "trail")).toEqual({ duration: 3, delay: -0.54 });
    expect(signalTiming(6, "dot").duration).toBe(3.49);
  });
});
