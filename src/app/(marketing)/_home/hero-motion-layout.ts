/**
 * Where the hero's channel icons travel (client, 2026-12-02,
 * repget-icon-motion (10).html, after mega.io): six large tiles and fifteen
 * small icons that fly on Bezier curves into the website field's globe as the
 * page scrolls, over fine wires with travelling dots that run from both edges
 * into the field. Scrolling back up brings them back.
 *
 * Pure - the design's own numbers and curves, measured in the hero's pixels -
 * so the motion can be tested without a browser. hero-motion.tsx measures the
 * real hero, field and globe, then applies `heroMotionFrame` for the scroll
 * position: transforms and opacities only.
 */

export type Box = { left: number; top: number; right: number; bottom: number };
type Point = { x: number; y: number };

/** The six large tiles, in the design's order. */
export const TILES = ["google", "instagram", "linkedin", "ai", "youtube", "x"] as const;
export type TileName = (typeof TILES)[number];

/** The fifteen small icons at the edges: their mark and tint, as the design lists them. */
export const AMBIENT = [
  ["G", "blue"],
  ["sparkle", "green"],
  ["in", "blue"],
  ["play", "orange"],
  ["x", ""],
  ["target", "orange"],
  ["P", ""],
  ["ring", "green"],
  ["f", "blue"],
  ["diamond", "orange"],
  ["dot", ""],
  ["@", "green"],
  ["Q", "blue"],
  ["play", "orange"],
  ["asterisk", ""],
] as const;

/** Below this width the tiles start from the phone's places. */
export const MOBILE_WIDTH = 800;
/** From here on the icons have arrived: the field is "landed" and the wires stand still. */
export const LANDED_AT = 0.89;
/** Lanes of wire on each side of the field (-3 to 3). */
export const LANES_PER_SIDE = 7;

/** Where each tile starts, as fractions of the hero's width and height. */
const DESKTOP_STARTS: readonly (readonly [number, number])[] = [
  [0.17, 0.17],
  [0.065, 0.49],
  [0.24, 0.77],
  [0.85, 0.22],
  [0.93, 0.54],
  [0.75, 0.81],
];
const MOBILE_STARTS: readonly (readonly [number, number])[] = [
  [0.18, 0.14],
  [0.11, 0.28],
  [0.23, 0.8],
  [0.82, 0.19],
  [0.88, 0.73],
  [0.72, 0.87],
];
/** Each tile's tilt before it flies in. */
const ANGLES = [-14, 9, -8, 12, -10, 7];

export type Wire = {
  d: string;
  accent: boolean;
  /** The two travelling dots: radius, seconds per run, and how far into the run they start. */
  dots: { r: number; seconds: number; begin: number }[];
};

export type TilePath = {
  /** Its size at the start, as a share of its full size: below 1 only where a phone's free space is too small. */
  fit: number;
  x: number;
  y: number;
  rail: number;
  angle: number;
  size: number;
};
export type AmbientPath = {
  /** False when no place near its lane keeps it clear of the words and buttons: it stays out. */
  shown: boolean;
  side: -1 | 1;
  lane: number;
  phase: number;
  x: number;
  y: number;
  size: number;
};

export type MotionLayout = {
  width: number;
  /** The globe's centre, where everything lands. */
  target: Point;
  wires: Wire[];
  tiles: TilePath[];
  ambient: AmbientPath[];
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const round = (n: number) => Math.round(n * 100) / 100;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** The wires: seven lanes a side, from just past the hero's edges to the field's ends. */
function wires(width: number, field: Box): Wire[] {
  const mid = (field.top + field.bottom) / 2;
  const spread = Math.min(width * 0.11, 152);
  const out: Wire[] = [];
  for (const side of [-1, 1] as const) {
    const outer = side < 0 ? -4 : width + 4;
    const end = side < 0 ? field.left - 3 : field.right + 3;
    const span = end - outer;
    for (let lane = -3; lane <= 3; lane++) {
      const y = mid + (lane * spread) / 3;
      const accent = Math.abs(lane) === 1;
      const seconds = round(4.6 + Math.abs(lane) * 0.5);
      out.push({
        d: `M ${round(outer)} ${round(y)} C ${round(outer + span * 0.33)} ${round(y)} ${round(end - span * 0.24)} ${round(mid + lane * 3)} ${round(end)} ${round(mid + lane)}`,
        accent,
        dots: [0, 1].map((j) => {
          const phase = ((lane + 3) * 0.133 + j * 0.47 + (side + 1) * 0.061) % 1;
          return {
            r: accent ? 2.5 : 1.6,
            seconds,
            begin: -round(phase * seconds),
          };
        }),
      });
    }
  }
  return out;
}

/** Kept between a resting icon and any word or button (2026-12-02 check: tiles sat behind phone buttons). */
export const CLEARANCE = 10;
/** A tilted tile's footprint: up to 14 degrees of tilt widen a square by about a fifth. */
const TILT_ROOM = 1.22;

const grow = (box: Box, by: number): Box => ({ left: box.left - by, top: box.top - by, right: box.right + by, bottom: box.bottom + by });

/**
 * The nearest place to `y`, straight up or down, where a square of `size`
 * centred on `x` overlaps none of `obstacles` and stays between `top` and
 * `bottom`; smaller (`scales`) when no full-size place is free. Null when
 * none is, within `reach` of `y`.
 */
export function clearSpot({
  x,
  y,
  size,
  obstacles,
  top,
  bottom,
  reach = Infinity,
  scales = [1],
}: {
  x: number;
  y: number;
  size: number;
  obstacles: readonly Box[];
  top: number;
  bottom: number;
  reach?: number;
  scales?: readonly number[];
}): { y: number; scale: number } | null {
  for (const scale of scales) {
    const half = (size * scale) / 2;
    const lo = top + half;
    const hi = bottom - half;
    if (lo > hi) continue;
    const free = (cy: number) => !obstacles.some((o) => x - half < o.right && x + half > o.left && cy - half < o.bottom && cy + half > o.top);
    const from = Math.min(hi, Math.max(lo, y));
    for (let d = 0; d <= reach && (from - d >= lo || from + d <= hi); d += 2) {
      for (const cy of d === 0 ? [from] : [from - d, from + d]) {
        if (cy >= lo && cy <= hi && free(cy)) return { y: cy, scale };
      }
    }
  }
  return null;
}

/**
 * The layout for a hero of this size, with the field and its globe where they
 * are in it (hero pixels) and the tiles' and small icons' rendered sizes.
 *
 * `text` is where the words and buttons outside the field are, and `top`
 * where the header ends over the pinned hero. Each icon starts where the
 * design puts it unless that touches one of them: then at the nearest clear
 * place up or down (a tile also clear of the field), a tile smaller if a
 * phone has no room for it, a small icon left out if nothing near its lane is
 * free. With nothing in the way the design's places stand.
 */
export function heroMotionLayout({
  width,
  height,
  field,
  globe,
  tileSizes,
  ambientSize,
  text = [],
  top = 0,
}: {
  width: number;
  height: number;
  field: Box;
  globe: Point;
  tileSizes: readonly number[];
  ambientSize: number;
  text?: readonly Box[];
  top?: number;
}): MotionLayout {
  const starts = width < MOBILE_WIDTH ? MOBILE_STARTS : DESKTOP_STARTS;
  const words = text.map((box) => grow(box, CLEARANCE));
  const blocked = [...words, grow(field, CLEARANCE)];
  const spacing = Math.min(54, width * 0.04);
  return {
    width,
    target: globe,
    wires: wires(width, field),
    tiles: TILES.map((_, i) => {
      const x = starts[i][0] * width;
      const size = tileSizes[i] ?? 0;
      const spot = clearSpot({ x, y: starts[i][1] * height, size: size * TILT_ROOM, obstacles: blocked, top, bottom: height, scales: [1, 0.85, 0.7, 0.55] });
      // The tiles already placed are in the way of the next ones: two never pile up on a phone.
      if (spot) {
        const half = (size * TILT_ROOM * spot.scale) / 2;
        blocked.push({ left: x - half - 6, top: spot.y - half - 6, right: x + half + 6, bottom: spot.y + half + 6 });
      }
      return {
        x,
        y: spot?.y ?? starts[i][1] * height,
        fit: spot?.scale ?? 0,
        rail: (i < 3 ? 0.055 : 0.945) * width,
        angle: ANGLES[i],
        size,
      };
    }),
    ambient: AMBIENT.map((_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const lane = (i % 7) - 3;
      const x = side < 0 ? width * 0.02 : width * 0.98;
      const y = globe.y + lane * spacing;
      // Within its own lane's neighbourhood, so the columns keep their shape.
      const spot = clearSpot({ x, y, size: ambientSize, obstacles: words, top, bottom: height, reach: Math.max(spacing * 1.5, ambientSize) });
      return {
        side,
        lane,
        phase: (i % 5) * 0.035,
        x,
        y: spot?.y ?? y,
        shown: spot !== null,
        size: ambientSize,
      };
    }),
  };
}

export type Placement = {
  x: number;
  y: number;
  rotate: number;
  scale: number;
  opacity: number;
};

export type MotionFrame = {
  tiles: Placement[];
  ambient: Placement[];
  /** The orange globe that appears on the field's globe as the tiles merge. */
  seed: number;
  wires: number;
  landed: boolean;
};

/** Where everything is at `progress` (0 at the top of the scroll track, 1 at its end). The same answer both ways. */
export function heroMotionFrame(layout: MotionLayout, progress: number): MotionFrame {
  const p = clamp(progress);
  const { target, width } = layout;

  const tiles = layout.tiles.map(({ x, y, rail, angle, size, fit }, i): Placement => {
    // Opposite tiles make three matched pairs, each arriving slightly later.
    const t = clamp((p - (i % 3) * 0.035) / 0.55);
    const u = smooth(t);
    const v = 1 - u;
    const px = v * v * v * x + 3 * v * v * u * rail + 3 * v * u * u * rail + u * u * u * target.x;
    const py = v * v * v * y + 3 * v * v * u * y + 3 * v * u * u * target.y + u * u * u * target.y;
    return {
      x: px - size / 2,
      y: py - size / 2,
      rotate: angle * v,
      // From its starting size down to the design's 0.14 at the globe.
      scale: fit + (0.14 - fit) * u,
      opacity: fit > 0 ? clamp((1 - t) * 9) : 0,
    };
  });

  const ambient = layout.ambient.map(({ side, lane, phase, x, y, size, shown }, i): Placement => {
    const t = clamp((p - phase) / 0.64);
    const u = smooth(t);
    const v = 1 - u;
    const targetX = target.x + ((i % 3) - 1) * Math.min(18, width * 0.025);
    // The design's JavaScript remainder: negative lanes give -2, -1 or 0.
    const targetY = target.y + (lane % 3) * Math.min(12, width * 0.018);
    const rail = side < 0 ? width * 0.04 : width * 0.96;
    const px = v * v * v * x + 3 * v * v * u * rail + 3 * v * u * u * (targetX + (rail - targetX) * 0.18) + u * u * u * targetX;
    const py = v * v * v * y + 3 * v * v * u * y + 3 * v * u * u * targetY + u * u * u * targetY;
    return {
      x: px - size / 2,
      y: py - size / 2,
      rotate: 0,
      scale: 1 - 0.18 * u,
      opacity: shown ? clamp((1 - t) * 4) * 0.9 : 0,
    };
  });

  const landed = p >= LANDED_AT;
  const open = clamp((p - 0.62) / 0.27);
  const amount = landed ? 1 : smooth(open);
  const merge = landed ? 0 : clamp((p - 0.46) / 0.14);
  return {
    tiles: landed ? tiles.map((tile) => ({ ...tile, opacity: 0 })) : tiles,
    ambient,
    seed: merge * (1 - clamp(amount * 2.5)),
    wires: clamp(0.45 + 0.55 * amount),
    landed,
  };
}

/** How far through the scroll track the page is: 0 until its top reaches the window's, 1 once the hero is about to leave. */
export function trackProgress(scrollY: number, trackTop: number, distance: number): number {
  return clamp((scrollY - trackTop) / Math.max(1, distance));
}
