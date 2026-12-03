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
  /** Its size at the start, as a share of its full size (1: the design's). */
  fit: number;
  x: number;
  y: number;
  rail: number;
  angle: number;
  size: number;
};
export type AmbientPath = {
  /** Always true: every small icon is shown, as in the design. */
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

/**
 * The layout for a hero of this size, with the field and its globe where they
 * are in it (hero pixels) and the tiles' and small icons' rendered sizes.
 *
 * Exactly the design (repget-icon-motion (10).html, measure()): every tile
 * starts at its fixed share of the hero (DESKTOP_STARTS, or MOBILE_STARTS
 * under 800px), full size, and every small icon at the edge of its lane. No
 * icon is ever moved or left out: on 2 Dec a "keep clear of the words" rule
 * found no free place in a 1600x770 window and hid them all.
 */
export function heroMotionLayout({
  width,
  height,
  field,
  globe,
  tileSizes,
  ambientSize,
}: {
  width: number;
  height: number;
  field: Box;
  globe: Point;
  tileSizes: readonly number[];
  ambientSize: number;
}): MotionLayout {
  const starts = width < MOBILE_WIDTH ? MOBILE_STARTS : DESKTOP_STARTS;
  const spacing = Math.min(54, width * 0.04);
  return {
    width,
    target: globe,
    wires: wires(width, field),
    tiles: TILES.map((_, i) => ({
      x: starts[i][0] * width,
      y: starts[i][1] * height,
      fit: 1,
      rail: (i < 3 ? 0.055 : 0.945) * width,
      angle: ANGLES[i],
      size: tileSizes[i] ?? 0,
    })),
    ambient: AMBIENT.map((_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const lane = (i % 7) - 3;
      return {
        side,
        lane,
        phase: (i % 5) * 0.035,
        x: side < 0 ? width * 0.02 : width * 0.98,
        y: globe.y + lane * spacing,
        shown: true,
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

/**
 * The progress to draw now. Under reduced motion (owner, 3 Dec 2026): always
 * 0 - every tile and small icon standing still at its start, whatever the
 * scroll and whether the field is in use - and, since nothing has arrived,
 * the field is never landed. Otherwise the field in use (focused or filled
 * in) holds everything landed, and the scroll drives the rest.
 */
export function heroMotionProgress({
  still,
  inUse,
  scrollY,
  trackTop,
  distance,
}: {
  still: boolean;
  inUse: boolean;
  scrollY: number;
  trackTop: number;
  distance: number;
}): number {
  if (still) return 0;
  if (inUse) return 1;
  return trackProgress(scrollY, trackTop, distance);
}
