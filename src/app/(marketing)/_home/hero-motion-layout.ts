/**
 * The hero's channel tiles, step-34 design (client 2026-12-08,
 * repget-step-34-graphite-backlink.html, `updateHeroMotion`): six
 * depth-layered 3D tiles start large around the headline, fly in through
 * depth while the page scrolls, and DOCK three on the left and three on the
 * right of the website field (above it when there is no room beside it, on
 * a phone, where all six start small in an arc above the headline). Then the hero holds still for a while with an orange ring on the
 * field, the wires lit and dots travelling along them.
 *
 * Pure geometry, so it can be tested without a browser: hero-motion.tsx
 * measures the page, calls these and writes the results as CSS variables.
 * The numbers are the design's own.
 */

/** In the design's DOM order (its CSS positions each one). */
export const TILES = ["instagram", "youtube", "google", "chatgpt", "linkedin", "x"] as const;
export type TileName = (typeof TILES)[number];

/** Which tiles dock on each side of the field; the first is the closest to it. */
export const DOCK_GROUPS: readonly [readonly TileName[], readonly TileName[]] = [
  ["google", "instagram", "linkedin"],
  ["chatgpt", "youtube", "x"],
];

type Angles = readonly [number, number, number];
type Flight = { start: Angles; edge: Angles; mid: Angles; x: number; y: number; arc: number; zoom: number };

/** Each tile's turn through depth (rx, ry, rz in degrees) and the point of the composition it passes. */
export const FLIGHTS: Record<TileName, Flight> = {
  instagram: { start: [-24, 18, -19], edge: [31, 102, -24], mid: [-9, 128, 19], x: 0.4, y: -0.31, arc: -0.15, zoom: 0.78 },
  youtube: { start: [-17, -20, 22], edge: [-20, -98, 32], mid: [20, -122, -12], x: 0.71, y: -0.24, arc: -0.1, zoom: 0.8 },
  google: { start: [9, 17, -23], edge: [-22, 83, -31], mid: [-14, 109, 14], x: 0.34, y: -0.1, arc: -0.13, zoom: 0.76 },
  chatgpt: { start: [17, -24, 24], edge: [28, -96, 24], mid: [18, -131, -17], x: 0.59, y: 0.13, arc: 0.16, zoom: 0.77 },
  linkedin: { start: [-16, 16, 15], edge: [24, -71, -22], mid: [-14, -103, 8], x: 0.38, y: 0.25, arc: 0.1, zoom: 0.7 },
  x: { start: [28, -22, -35], edge: [-31, 78, 32], mid: [12, 117, 11], x: 0.64, y: 0.29, arc: 0.13, zoom: 0.72 },
};

/** The wires' fan: seven rows a side, 48 viewBox units apart; the third and fifth are the accent ones. */
export const WIRE_VIEW = { width: 1600, height: 800 } as const;
export const WIRE_ROWS = 7;
export const ACCENT_ROWS: readonly number[] = [2, 4];

export type ScrollPlan = {
  /** Scroll before the hero pins (the field rises to about the middle of the window). */
  travel: number;
  /** Scroll over which the tiles fly in and dock (progress 0 -> 1). */
  motionTravel: number;
  /** Scroll the docked hero then holds still with the field highlighted. */
  hold: number;
  /** The pinned block's sticky top (px, often below 0). */
  pinTop: number;
  /** The extra scroll length the scene adds under the pinned block. */
  holdDistance: number;
};

/**
 * The design's scroll plan. `sceneTop` is the scene's top in the document,
 * `formMiddle` the field's middle from the hero's top.
 */
export function heroScrollPlan({
  sceneTop,
  formMiddle,
  formHeight,
  headerHeight,
  viewport,
  reduced,
}: {
  sceneTop: number;
  formMiddle: number;
  formHeight: number;
  headerHeight: number;
  viewport: number;
  reduced: boolean;
}): ScrollPlan {
  const targetY = Math.max(headerHeight + formHeight / 2 + 30, viewport * 0.49);
  const formStartY = sceneTop + formMiddle;
  const travel = Math.max(35, Math.min(420, Math.max(95, formStartY - targetY), formStartY - headerHeight - formHeight / 2 - 24));
  const motionTravel = travel + Math.round(Math.max(340, Math.min(620, viewport * 0.6)));
  const hold = reduced ? 0 : Math.round(Math.max(433, Math.min(700, viewport * ((0.98 * 2) / 3))));
  return { travel, motionTravel, hold, pinTop: sceneTop - travel, holdDistance: reduced ? 0 : hold + motionTravel - travel };
}

/** Where the scroll is in the plan: the flight's progress, and whether the docked hero is holding. */
export function heroScrollState(scrollY: number, plan: ScrollPlan, reduced: boolean): { progress: number; holding: boolean; docked: boolean } {
  if (reduced) return { progress: 0, holding: false, docked: false };
  const progress = Math.min(1, Math.max(0, scrollY / plan.motionTravel));
  return {
    progress,
    holding: scrollY >= plan.motionTravel && scrollY < plan.motionTravel + plan.hold,
    docked: progress === 1,
  };
}

/** The hero's measurements, in px from the hero's top left. */
export type HeroGeometry = {
  width: number;
  height: number;
  form: { left: number; right: number; top: number; height: number };
  /** Each tile's centre in the layout (offsetLeft/Top + half its size) and its size; size 0 = hidden on this screen. */
  tiles: Partial<Record<TileName, { x: number; y: number; size: number }>>;
};

export type TilePose = { dx: number; dy: number; scale: number; rx: number; ry: number; rz: number; bob: number; /** 1 = fully shown. Below 1 only where the tiles leave instead of docking (a phone). */ opacity: number };

/** The tile's first pose: where CSS puts it, turned as the design starts it. Also the pose without motion. */
export function startPose(name: TileName): TilePose {
  const [rx, ry, rz] = FLIGHTS[name].start;
  return { dx: 0, dy: 0, scale: 1, rx, ry, rz, bob: 5, opacity: 1 };
}

export function tileTransform(pose: Pick<TilePose, "rx" | "ry" | "rz">): string {
  return `perspective(1050px) rotateZ(${pose.rz.toFixed(2)}deg) rotateY(${pose.ry.toFixed(2)}deg) rotateX(${pose.rx.toFixed(2)}deg)`;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const curve = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

/** On a phone the tiles are fully gone this far into the docking, while still about two thirds of their flight size. */
const FADE_BY = 0.5;

export type DockSide = { size: number; above: boolean; slots: { name: TileName; x: number; y: number }[] };

/**
 * Where each visible tile docks, and at what size: beside the field, or - when
 * the side is too narrow for that, as on a phone - towards a point above it,
 * where it never arrives: it fades out on the way (tilePoses).
 */
export function dockSlots(geom: HeroGeometry): [DockSide, DockSide] {
  const { form } = geom;
  const middle = form.top + form.height / 2;
  const sides = [form.left, geom.width - form.right];
  return DOCK_GROUPS.map((names, side) => {
    const group = names.filter((n) => (geom.tiles[n]?.size ?? 0) > 0);
    const space = sides[side];
    const gap = 7;
    const edge = 10;
    const width = group.length ? Math.min(46, (space - edge - 10 - gap * (group.length - 1)) / group.length) : 46;
    const above = width < 26;
    const size = above ? Math.min(24, Math.max(18, form.height * 0.38)) : Math.max(26, width);
    const slots = group.map((name, i) => {
      const distance = edge + size / 2 + i * (size + gap);
      const x = above ? (side === 0 ? form.left + distance : form.right - distance) : side === 0 ? form.left - distance : form.right + distance;
      const y = above ? form.top - 3 - size / 2 : middle;
      return { name, x, y };
    });
    return { size, above, slots };
  }) as [DockSide, DockSide];
}

/**
 * Every visible tile's pose at `progress` (0..1). Up to 76% of the scroll the
 * tiles fly inward through the composition turning through depth; then they
 * converge on their dock, shrinking to the dock's size and turning flat.
 * Where the dock is above the field (a phone), they are gone before they are
 * small: Daniel, 2026-12-15, "we don't want them small at all on mobile, they
 * disturb; initial is fine and scrolling effect is fine, but final position is
 * not good". Scrolling back brings them back the same way.
 */
export function tilePoses(geom: HeroGeometry, progress: number, reduced: boolean): Partial<Record<TileName, TilePose>> {
  const out: Partial<Record<TileName, TilePose>> = {};
  const middle = geom.form.top + geom.form.height / 2;
  const narrow = geom.width <= 700;
  const split = 0.76;
  dockSlots(geom).forEach((dock, side) => {
    for (const [index, slot] of dock.slots.entries()) {
      const name = slot.name;
      const tile = geom.tiles[name]!;
      if (reduced) {
        out[name] = { ...startPose(name), bob: 0 };
        continue;
      }
      const f = FLIGHTS[name];
      const { x, y, size: tileSize } = tile;
      const endScale = Math.min(1, dock.size / tileSize);
      /*
        On a phone a side's three tiles share one passing point, spread apart
        (-1, 0, +1 from the outermost, as they start and dock) so they never
        fly through each other (client, 2026-12-12: all six now show on phones).
      */
      const spread = narrow ? index - (dock.slots.length - 1) / 2 : 0;
      const mx = narrow ? geom.width * (side === 0 ? 0.37 + spread * 0.11 : 0.64 - spread * 0.11) : geom.width * f.x;
      const my = Math.max(
        tileSize * 0.24,
        Math.min(geom.height - tileSize * 0.24, middle + geom.height * (narrow ? (side === 0 ? -0.22 : 0.17) + spread * 0.06 : f.y)),
      );
      const direction = side === 0 ? 1 : -1;
      // A shared tangent makes the hand-over from the fly-through to the docking continuous.
      const vx = direction * Math.min(geom.width * 0.08, 95);
      const vy = geom.height * (f.arc > 0 ? -0.045 : 0.045);
      let px: number;
      let py: number;
      let scale: number;
      let angles: number[];
      let opacity = 1;
      if (progress <= split) {
        const t = progress / split;
        const u = t * (2 - t) * 0.12 + t * 0.88;
        px = curve(x, x + (mx - x) * 0.5, mx - vx, mx, u);
        py = curve(y, y + (my - y) * 0.34 + geom.height * f.arc, my - vy, my, u);
        scale = mix(1, f.zoom, smooth(t));
        angles =
          t < 0.57
            ? f.start.map((v, k) => mix(v, f.edge[k], smooth(t / 0.57)))
            : f.edge.map((v, k) => mix(v, f.mid[k], smooth((t - 0.57) / 0.43)));
      } else {
        const t = (progress - split) / (1 - split);
        px = curve(mx, mx + vx * 0.31, slot.x + direction * geom.width * 0.022, slot.x, t);
        py = curve(my, my + vy * 0.31, slot.y, slot.y, t);
        scale = mix(f.zoom, endScale, smooth(t));
        angles = f.mid.map((v) => mix(v, 0, smooth(t)));
        if (dock.above) opacity = 1 - smooth(Math.min(1, t / FADE_BY));
      }
      out[name] = { dx: px - x, dy: py - y, scale, rx: angles[0], ry: angles[1], rz: angles[2], bob: 5 * (1 - progress), opacity };
    }
  });
  return out;
}

/**
 * The fan of wires, in the SVG's 1600x800 viewBox (stretched over the hero):
 * seven rows from each edge curving into the field's middle, ending exactly
 * at its left and right edges.
 */
export function heroWires(geom: Pick<HeroGeometry, "width" | "height" | "form"> | null): string[] {
  const { width: W, height: H } = WIRE_VIEW;
  // Before measuring, the design's own first drawing.
  const ly = geom ? ((geom.form.top + geom.form.height / 2) / geom.height) * H : 529;
  const lx = geom ? (geom.form.left / geom.width) * W : 470;
  const rx = geom ? (geom.form.right / geom.width) * W : 1130;
  const out: string[] = [];
  for (let i = 0; i < WIRE_ROWS * 2; i++) {
    const isLeft = i < WIRE_ROWS;
    const row = i % WIRE_ROWS;
    const startX = isLeft ? 0 : W;
    const endX = isLeft ? lx : rx;
    const startY = ly + (row - 3) * 48;
    const c1 = startX + (endX - startX) * 0.32;
    const c2 = startX + (endX - startX) * 0.66;
    const n = (v: number) => Number(v.toFixed(1));
    out.push(`M${n(startX)} ${n(startY)} C ${n(c1)} ${n(startY)}, ${n(c2)} ${n(ly)}, ${n(endX)} ${n(ly)}`);
  }
  return out;
}

/** The travelling signal on wire `i`: its loop time and its (negative) start offset, in seconds. */
export function signalTiming(i: number, kind: "trail" | "dot"): { duration: number; delay: number } {
  return {
    duration: Number((3.0 + (i % 5) * 0.49).toFixed(2)),
    delay: Number((-((i * 1.17 + 0.42) % 4.8) - (kind === "trail" ? 0.12 : 0)).toFixed(2)),
  };
}
