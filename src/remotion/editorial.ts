import type { BrandLook, CreativeDirection, EditorialImage, MediaItem, ProductionChoices, ReelProps, ShotPlan, VideoFormat, VideoScript } from "../lib/video/formats";
import { boundClipText, cleanClipText, CLIP_FONTS, CLIP_SIZE, countLines, shownClipText, type ClipTextStyle } from "./clip-text";
import { GRID_SAFE, safeArea, type SceneRole } from "./production";
import { isProduction, type ProductionReelProps } from "./props";
import { emphasis, splitWords } from "./text";
import { contrast } from "./theme";

/**
 * The editorial look (client, 2026-11-26: "the rest of kind educational
 * content ... looks cheap and simple ... grabbing images from the blog post,
 * insert few captions there as carousel and making the photos carousel
 * looking premium", his reference: black, huge condensed white capitals, the
 * key words in red, a real photo overlapping bottom right). The rules here
 * are shared by the carousel slides, the reel and the editor, so a slide, a
 * scene and the drag box agree on where the words and the picture are.
 *
 * Pure: no React, no fonts (directions/Editorial.tsx draws it).
 */

/** The reference's red, for a brand without a colour that reads on black. */
export const EDITORIAL_RED = "#ff2d2d";
/** The near-black the slides sit on. */
export const EDITORIAL_INK = "#0b0b0d";

export type Frame = { width: number; height: number };
export type Bounds = { top: number; bottom: number; left: number; right: number };

export const EDITORIAL_FRAMES: Record<VideoFormat, Frame> = {
  carousel: { width: 1080, height: 1350 },
  reel: { width: 1080, height: 1920 },
  story: { width: 1080, height: 1920 },
};

/** The brand row's height and its distance from the bottom of the slide or the reel's safe area. */
export const EDITORIAL_FOOTER = { carousel: { bottom: 52, height: 56 }, video: { above: 34, height: 56 } } as const;

/**
 * Where text and pictures may go: inside the slide, above its brand row; in a
 * reel or Story, inside the safe area (out of the apps' buttons and caption).
 */
export function editorialBounds(format: VideoFormat): Bounds {
  if (format === "carousel") {
    const footer = EDITORIAL_FOOTER.carousel;
    return { top: 64, bottom: EDITORIAL_FRAMES.carousel.height - footer.bottom - footer.height - 34, left: 80, right: 1000 };
  }
  const safe = safeArea(format === "story");
  const footer = EDITORIAL_FOOTER.video;
  return { top: safe.top + 10, bottom: safe.bottom - footer.above - footer.height - 30, left: safe.left, right: safe.right };
}

const hex = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** 0 (grey) to 1 (pure colour). */
function saturation(color: string): number {
  const n = Number.parseInt(color.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const l = (max + min) / 2;
  return (max - min) / (1 - Math.abs(2 * l - 1));
}

/**
 * The highlight colour a video starts with: the brand's accent, else its main
 * colour, when it is a real colour that stands out on black; else the
 * reference's red. A pale or grey brand colour would not read as a highlight.
 */
export function editorialAccent(brand?: Pick<BrandLook, "primary" | "accent"> | null): string {
  for (const color of [brand?.accent, brand?.primary]) {
    if (hex(color) && saturation(color) >= 0.5 && contrast(color, EDITORIAL_INK) >= 4.5 && contrast(color, "#ffffff") >= 2) return color.toLowerCase();
  }
  return EDITORIAL_RED;
}

/**
 * The text style an editorial video starts with (the reference): the
 * Impact-style face in capitals, white, left aligned at the top, as large as
 * it fits, the brand's highlight colour for the *starred* words. The customer
 * changes any of it in the editor (one style for the whole video).
 */
export function editorialDefaultStyle(format: VideoFormat, brand?: Pick<BrandLook, "primary" | "accent"> | null): ClipTextStyle {
  const frame = EDITORIAL_FRAMES[format] ?? EDITORIAL_FRAMES.reel;
  const bounds = editorialBounds(format);
  // A reel opens inside the band the Instagram profile grid keeps (GRID_SAFE).
  const top = format === "carousel" ? 100 : Math.max(bounds.top + 50, GRID_SAFE.top);
  return boundClipText({
    font: "anton",
    weight: 400,
    size: format === "carousel" ? 150 : 140,
    color: "#ffffff",
    align: "left",
    case: "upper",
    stroke: 0,
    strokeColor: "#000000",
    bg: "none",
    accent: editorialAccent(brand),
    x: (bounds.left / frame.width) * 100,
    // Rounded up: the style keeps one decimal, and rounding down would put a reel one pixel above GRID_SAFE.
    y: Math.ceil((top / frame.height) * 1000) / 10,
    w: ((bounds.right - bounds.left) / frame.width) * 100,
  });
}

/** The video's text style: the customer's own (with a highlight colour), else the default. */
export function editorialStyleOf(production: Pick<ProductionChoices, "textStyle"> | null | undefined, format: VideoFormat, brand?: Pick<BrandLook, "primary" | "accent"> | null): ClipTextStyle {
  const own = cleanClipText(production?.textStyle);
  if (!own) return editorialDefaultStyle(format, brand);
  return own.accent ? own : { ...own, accent: editorialAccent(brand) };
}

/* ---------------------------------------------------------------------------
 * Highlighted words: the writer stars one or two words ("Instagram just gave
 * you *an advantage*. *Use it*"). They show in the highlight colour; the
 * stars themselves are never shown (nor spoken, nor posted).
 * ------------------------------------------------------------------------ */

const MARKED = /\*([^*\n]+)\*/g;

/**
 * The text without its stars, for every place it is shown, spoken or posted:
 * every asterisk goes, paired or not. The one rule: lib/video/editorial-images.ts
 * plainText (post texts, titles, the voice) is this function.
 */
export function stripHighlight(text: string): string {
  if (!text.includes("*")) return text;
  return text.replace(/\*+/g, "").replace(/[ \t]{2,}/g, " ").trim();
}

/** The longest point title: an editorial slide's statement is up to about twelve words, the other productions' a short heading. */
export const EDITORIAL_TITLE_MAX = 90;
export function pointTitleMax(direction: CreativeDirection): number {
  return direction === "editorial" ? EDITORIAL_TITLE_MAX : 48;
}

export type HighlightRun = { text: string; strong: boolean };

/** The text cut into plain and highlighted runs, the stars removed (a lone star is dropped). */
export function highlightRuns(text: string): HighlightRun[] {
  const runs: HighlightRun[] = [];
  const push = (value: string, strong: boolean) => {
    const clean = value.replace(/\*/g, "");
    if (!clean) return;
    const last = runs[runs.length - 1];
    if (last && last.strong === strong) last.text += clean;
    else runs.push({ text: clean, strong });
  };
  let at = 0;
  for (const match of text.matchAll(MARKED)) {
    const index = match.index ?? 0;
    push(text.slice(at, index), false);
    push(match[1], true);
    at = index + match[0].length;
  }
  push(text.slice(at), false);
  return runs;
}

export function hasHighlight(text: string): boolean {
  return highlightRuns(text).some((run) => run.strong && run.text.trim() !== "");
}

export type EditorialWord = { text: string; strong: boolean };

/**
 * The words to draw, each highlighted or not. A word is highlighted when any
 * of it was starred ("*advantage*." keeps its full stop in the colour). A
 * text with no stars (older ideas, or a customer who wrote none) gets the
 * templates' own pick when `auto`: the figures, else the closing words.
 */
export function editorialWords(text: string, auto = true): EditorialWord[] {
  const words: EditorialWord[] = [];
  let open = false;
  for (const run of highlightRuns(text)) {
    for (const piece of run.text.split(/(\s+)/)) {
      if (!piece) continue;
      if (/^\s+$/.test(piece)) {
        open = false;
        continue;
      }
      const last = words[words.length - 1];
      if (open && last) {
        last.text += piece;
        last.strong ||= run.strong;
      } else words.push({ text: piece, strong: run.strong });
      open = true;
    }
  }
  if (auto && words.length > 2 && !words.some((word) => word.strong)) {
    const strong = emphasis(words.map((word) => word.text));
    return words.map((word, i) => ({ ...word, strong: strong.has(i) }));
  }
  return words;
}

/** The script with every star removed: what the other looks draw (only the editorial look highlights). */
export function plainScript(script: VideoScript): VideoScript {
  return {
    ...script,
    hook: stripHighlight(script.hook),
    points: script.points.map((point) => ({
      ...point,
      title: stripHighlight(point.title),
      detail: stripHighlight(point.detail ?? ""),
      stat: point.stat ? { ...point.stat, suffix: stripHighlight(point.stat.suffix), label: stripHighlight(point.stat.label) } : null,
    })),
    proof: stripHighlight(script.proof),
    cta: stripHighlight(script.cta),
  };
}


/**
 * The props as every look but the editorial one draws them: the stars
 * removed from the script and the closing line (Reel.tsx, Slide.tsx), so a
 * video switched to another look never shows them.
 */
export function withoutStars<P extends ReelProps & Partial<ProductionReelProps>>(props: P): P {
  if (props.direction === "editorial" && isProduction(props)) return props;
  const ctaText = props.production?.ctaText;
  return {
    ...props,
    script: plainScript(props.script),
    ...(props.production && ctaText ? { production: { ...props.production, ctaText: stripHighlight(ctaText) } } : {}),
  };
}

/* ---------------------------------------------------------------------------
 * Pictures and layouts.
 * ------------------------------------------------------------------------ */

/**
 * The pictures an editorial video uses: the plan's (the website's own, found
 * when the idea was written), else the idea's own pictures (the website's and
 * those the customer added). Never stock: none means typographic slides.
 */
export function editorialImages(plan: Pick<ShotPlan, "images"> | null | undefined, media?: MediaItem[] | null): EditorialImage[] {
  const planned = (plan?.images ?? []).filter((image) => image && typeof image.url === "string" && image.url !== "");
  if (planned.length) return planned;
  const seen = new Set<string>();
  return (media ?? [])
    .filter((item) => item.kind === "image" && item.url && !seen.has(item.url) && seen.add(item.url))
    .map((item) => ({ url: item.url, alt: null, source: "website" as const, pageUrl: null, width: null, height: null }));
}

/**
 * The picture a slide or scene shows: the cover the first, the next part the
 * next one, and none once they run out - a picture is never shown twice in
 * full (client, 2026-12-02: the same blog picture cropped on every slide
 * looked cheap). The closing card shows the cover's picture again, darkened.
 */
export function editorialImageFor(images: EditorialImage[] | null | undefined, partIndex: number, role: SceneRole | null = null): EditorialImage | null {
  const list = (images ?? []).filter((image) => image && typeof image.url === "string" && image.url !== "");
  if (!list.length) return null;
  if (role === "cta") return list[0];
  const i = Math.max(0, Math.floor(Number.isFinite(partIndex) ? partIndex : 0));
  return list[i] ?? null;
}

/** A soft background for the slides without a picture: the cover's picture, blurred (Editorial.tsx Haze). */
export function editorialHaze(images: EditorialImage[] | null | undefined): EditorialImage | null {
  return editorialImageFor(images, 0);
}

/**
 * A picture shown whole: a diagram, chart or screenshot (its own words and
 * flat colours) or any wide picture - a blog's featured image (1200x630) is
 * usually both, with its own headline in it. Cropped to fill a tall slide it
 * loses its sides and its words (client, 2026-12-02, repget.com's own blog
 * pictures under a tilted card). Unknown sizes count as not wide.
 */
export function shownWhole(image: Pick<EditorialImage, "graphic" | "width" | "height"> | null | undefined): boolean {
  if (!image) return false;
  if (image.graphic === true) return true;
  return Boolean(image.width && image.height && image.width / image.height >= 1.25);
}

/** The picture's width over its height, for the whole-picture panel (a blog's featured image when unknown). */
export function editorialAspect(image: Pick<EditorialImage, "width" | "height"> | null | undefined): number {
  const ratio = image?.width && image?.height ? image.width / image.height : 1200 / 630;
  return Math.max(0.6, Math.min(2.4, ratio));
}

/**
 * How a slide or scene is laid out (client, 2026-12-02: "clean image with
 * text", no picture tilted over the words, nothing cut):
 *  - showcase: the words, and under them the picture whole in a rounded panel,
 *    on the picture's own colours blurred;
 *  - bleed: a photo full frame under a dark gradient, the words on it;
 *  - end: the closing line over the cover's photo, darkened, with the brand large;
 *  - type: no picture of its own - the words alone, on the cover's picture
 *    blurred, else on the brand colour.
 * Words and picture never overlap.
 */
export type EditorialLayout = "showcase" | "bleed" | "end" | "type";

export function editorialLayout(role: SceneRole, image: Pick<EditorialImage, "graphic" | "width" | "height"> | null): EditorialLayout {
  if (!image) return "type";
  if (role === "cta") return shownWhole(image) ? "type" : "end";
  return shownWhole(image) ? "showcase" : "bleed";
}

/** The share of the text area the words may take: the rest is the picture's. */
const TEXT_SHARE: Record<EditorialLayout, number> = { showcase: 0.46, bleed: 1, end: 1, type: 1 };

export type EditorialTextBox = {
  left: number;
  top: number;
  width: number;
  /** The title's size, made smaller where it would not fit (never under CLIP_SIZE.min). */
  size: number;
  lineHeight: number;
  /** The supporting line: its size and the gap above it. */
  detailSize: number;
  detailGap: number;
  /** The whole block, title and supporting line, as estimated. */
  height: number;
};

export type EditorialRect = { left: number; top: number; width: number; height: number };

export type EditorialScene = {
  frame: Frame;
  bounds: Bounds;
  text: EditorialTextBox;
  /** Whether the text sits in the upper part of the frame (the picture then goes under it). */
  textTop: boolean;
  /**
   * Where the picture goes for a card, frame or cover layout; null for the
   * full-frame ones. Under the text, the slide lays it out after the text as
   * drawn (directions/Editorial.tsx), so this is its estimate there.
   */
  photo: EditorialRect | null;
  /** Px between the text and the picture. */
  gap: number;
  /** The cover card's overlap of the last line, and the frame picture's fade into black. */
  overlap: number;
  fade: number;
};

export function editorialLineHeight(style: Pick<ClipTextStyle, "font" | "bg">): number {
  if (style.bg === "dark" || style.bg === "light" || style.bg === "orange") return 1.42;
  return style.font === "anton" ? 1.02 : style.font === "marker" ? 1.18 : 1.1;
}

/**
 * The text block and the picture of one slide or scene. The text keeps the
 * customer's place (x, y, width in percent of the frame) and shrinks until it
 * fits its share; the picture takes the larger free side, so moving the text
 * to the bottom puts the picture on top.
 */
/**
 * `centre`: a slide of words alone with the default style stands in the middle
 * of the frame (client, 2026-12-02: text at the top over an empty slide looked
 * unfinished); a customer's own place is kept.
 */
export function editorialScene(title: string, detail: string | null, style: ClipTextStyle, format: VideoFormat, layout: EditorialLayout, aspect = 1200 / 630, centre = false): EditorialScene {
  const frame = EDITORIAL_FRAMES[format] ?? EDITORIAL_FRAMES.reel;
  const bounds = editorialBounds(format);
  const bound = boundClipText(style);
  const left = Math.round((bound.x / 100) * frame.width);
  const width = Math.round((bound.w / 100) * frame.width);
  const lineHeight = editorialLineHeight(bound);
  const shown = shownClipText(stripHighlight(title), bound);
  const em = bound.case === "upper" ? CLIP_FONTS[bound.font].upper : CLIP_FONTS[bound.font].em;
  const longest = splitWords(shown).reduce((n, word) => Math.max(n, word.length), 1);
  const detailText = detail ? stripHighlight(detail) : "";
  const detailSize = format === "carousel" ? 36 : 40;
  const detailGap = detailText ? Math.round(detailSize * 0.8) : 0;
  const detailHeight = detailText ? detailGap + countLines(detailText, width, detailSize * 0.56) * detailSize * 1.3 : 0;
  const room = (bounds.bottom - bounds.top) * TEXT_SHARE[layout];
  const boxed = bound.bg === "dark" || bound.bg === "light" || bound.bg === "orange";
  let size = bound.size;
  let titleHeight = 0;
  for (;;) {
    const inner = boxed ? width - size * 0.72 : width;
    titleHeight = countLines(shown, inner, size * em) * size * lineHeight;
    if (size <= CLIP_SIZE.min || (longest * size * em <= inner && titleHeight + detailHeight <= room)) break;
    size = Math.max(CLIP_SIZE.min, size - 2);
  }
  const height = Math.round(titleHeight + detailHeight);
  const wanted = Math.round((bound.y / 100) * frame.height);
  const middle = Math.round(bounds.top + (bounds.bottom - bounds.top - height) * 0.45);
  const top = Math.max(bounds.top, Math.min(centre && layout === "type" ? middle : wanted, bounds.bottom - height));
  const text: EditorialTextBox = { left, top, width, size, lineHeight, detailSize, detailGap, height };

  const gap = format === "carousel" ? 44 : 56;
  const overlap = Math.round(text.size * 0.55);
  const fade = Math.round(frame.height * 0.08);
  const below = bounds.bottom - (top + height + gap);
  const above = top - gap - bounds.top;
  const textTop = below >= above;
  let photo: EditorialRect | null = null;
  if (layout === "showcase") {
    // The picture whole, as wide as the text area, centred in the room on the free side of the words.
    const y0 = textTop ? top + height + gap : bounds.top;
    const y1 = textTop ? bounds.bottom : top - gap;
    const room = Math.max(0, y1 - y0);
    let w = bounds.right - bounds.left;
    let h = Math.round(w / aspect);
    if (h > room) {
      h = room;
      w = Math.round(h * aspect);
    }
    photo = { left: Math.round((frame.width - w) / 2), top: Math.round(y0 + (room - h) / 2), width: w, height: h };
  }
  return { frame, bounds, text, textTop, photo, gap, overlap, fade };
}

/**
 * The smallest a picture shown whole beside the words may be (a share of the
 * frame's width and height), and how much smaller than on a slide of their
 * own the words may get to make room for it: long words shrunk to half size
 * beside a picture read badly (client, 2026-12-02).
 */
export const SHOWCASE_MIN = { width: 0.55, height: 0.2, textScale: 0.75 } as const;

export type EditorialFit = { layout: EditorialLayout; scene: EditorialScene; crowded: boolean };

/**
 * A part's layout and scene: editorialLayout's, except a picture shown whole
 * that would crowd the words (SHOWCASE_MIN) - the slide is then the words
 * alone, big, over that picture blurred (`crowded`; directions/Editorial.tsx).
 */
export function editorialFit(title: string, detail: string | null, style: ClipTextStyle, format: VideoFormat, role: SceneRole, image: EditorialImage | null, centre = false): EditorialFit {
  const layout = editorialLayout(role, image);
  const scene = editorialScene(title, detail, style, format, layout, editorialAspect(image), centre);
  if (layout !== "showcase") return { layout, scene, crowded: false };
  const alone = editorialScene(title, detail, style, format, "type", undefined, centre);
  const roomy =
    scene.photo !== null &&
    scene.text.size >= alone.text.size * SHOWCASE_MIN.textScale &&
    scene.photo.width >= scene.frame.width * SHOWCASE_MIN.width &&
    scene.photo.height >= scene.frame.height * SHOWCASE_MIN.height;
  return roomy ? { layout, scene, crowded: false } : { layout: "type", scene: alone, crowded: true };
}

/** Whether a scene's words fit their share of the frame (at the smallest size they may shrink to). */
export function editorialTextFits(scene: Pick<EditorialScene, "bounds" | "text">, layout: EditorialLayout): boolean {
  return scene.text.height <= (scene.bounds.bottom - scene.bounds.top) * TEXT_SHARE[layout] + 1;
}

/* ---------------------------------------------------------------------------
 * The reel's timing: the words rise in one after another, the highlighted
 * ones pop once they are up. The cover still (cover.ts) waits for the last.
 * ------------------------------------------------------------------------ */

export const EDITORIAL_REVEAL = { start: 3, stagger: 1.6, pop: 5, settle: 22 } as const;
/** Frames the next part takes to slide in over the last one, like a swipe. */
export const EDITORIAL_PUSH = 10;

/** The frame (within a scene) by which a title of `words` words is fully drawn. */
export function editorialSettledFrame(words: number): number {
  return Math.round(EDITORIAL_REVEAL.start + EDITORIAL_REVEAL.stagger * Math.max(0, words - 1) + EDITORIAL_REVEAL.pop + EDITORIAL_REVEAL.settle);
}
