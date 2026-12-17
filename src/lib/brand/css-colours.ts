/**
 * Just enough CSS to see which colours a website uses, and where: its rules
 * (selector and declarations), its custom properties, and colour values as
 * #rrggbb. Pure. Not a full parser: what it cannot read is skipped, never
 * guessed. Every character is looked at once, so a huge stylesheet costs no
 * more than its length.
 */

export type CssRule = { selector: string; declarations: [property: string, value: string][] };

const MAX_RULES = 12_000;
const COLOUR_PROPERTY = /^(?:--[\w-]+|color|background|background-color|border|border-color|border-bottom|border-bottom-color|fill)$/;

function withoutComments(css: string): string {
  let out = "";
  let at = 0;
  for (;;) {
    const open = css.indexOf("/*", at);
    if (open === -1) return out + css.slice(at);
    out += css.slice(at, open);
    const close = css.indexOf("*/", open + 2);
    if (close === -1) return out;
    at = close + 2;
  }
}

/** Where the block opened at `open` closes. */
function blockEnd(css: string, open: number): number {
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const c = css.charCodeAt(i);
    if (c === 123) depth += 1;
    else if (c === 125 && --depth === 0) return i;
  }
  return css.length;
}

/** "color:red;background:#fff" as pairs; only the properties that carry a colour, the last value winning. */
export function declarationsOf(body: string): [string, string][] {
  const found = new Map<string, string>();
  for (const part of body.split(";")) {
    if (part.includes("{")) continue;
    const colon = part.indexOf(":");
    if (colon <= 0) continue;
    const property = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).replace(/!important/i, "").trim();
    if (value && value.length <= 300 && COLOUR_PROPERTY.test(property)) found.set(property, value);
  }
  return [...found];
}

/** The rules of a stylesheet: @media, @supports and @layer are read through, except print and dark-mode ones. */
export function cssRules(source: string): CssRule[] {
  const css = withoutComments(source);
  const rules: CssRule[] = [];
  let start = 0;
  for (let i = 0; i < css.length && rules.length < MAX_RULES; i++) {
    const c = css[i];
    if (c === ";" || c === "}") start = i + 1;
    if (c !== "{") continue;
    const prelude = css.slice(start, i).trim();
    const at = /^@(?:media|supports|layer|container)\b/i.test(prelude);
    if (at && !/\bprint\b|prefers-color-scheme\s*:\s*dark/i.test(prelude)) {
      start = i + 1;
      continue;
    }
    const end = blockEnd(css, i);
    if (!prelude.startsWith("@") && prelude.length <= 2_000) {
      const declarations = declarationsOf(css.slice(i + 1, end));
      if (declarations.length > 0) rules.push({ selector: prelude, declarations });
    }
    i = end;
    start = end + 1;
  }
  return rules;
}

const channel = (value: number) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0");
const hexOf = (r: number, g: number, b: number) => `#${channel(r)}${channel(g)}${channel(b)}`;

/** "50%" of `full`, or the number itself. */
const part = (text: string, full: number) => (text.endsWith("%") ? (parseFloat(text) / 100) * full : parseFloat(text));

function fromHsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  };
  return hexOf(f(0), f(8), f(4));
}

function fromOklch(l: number, c: number, h: number): string {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const gamma = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
  return hexOf(
    gamma(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
    gamma(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
    gamma(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
  );
}

/** Colours less see-through than this count as the colour itself. */
const MIN_ALPHA = 0.6;
const FIRST_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\([^()]{1,80}\)|\b(?:white|black)\b/i;

/** A custom property's value with every var() in it replaced by what it stands for. */
export function resolveVars(value: string, vars: ReadonlyMap<string, string>): string {
  let out = value;
  for (let round = 0; round < 6 && out.includes("var("); round++) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_all, name: string, fallback?: string) => vars.get(name) ?? fallback?.trim() ?? "").slice(0, 400);
  }
  return out;
}

/** The first colour written in a CSS value as #rrggbb; null without one, or when it is see-through. */
export function cssColour(value: string, vars: ReadonlyMap<string, string> = new Map()): string | null {
  const text = resolveVars(value, vars).trim().toLowerCase();
  // Bare channels, as many themes store them: "24 95% 53%" (hsl) or "234, 88, 12" (rgb).
  const bareHsl = /^(\d{1,3}(?:\.\d+)?)(?:deg)?[\s,]+(\d{1,3}(?:\.\d+)?)%[\s,]+(\d{1,3}(?:\.\d+)?)%$/.exec(text);
  if (bareHsl) return fromHsl(Number(bareHsl[1]), Number(bareHsl[2]) / 100, Number(bareHsl[3]) / 100);
  const bareRgb = /^(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/.exec(text);
  if (bareRgb) return hexOf(Number(bareRgb[1]), Number(bareRgb[2]), Number(bareRgb[3]));

  const found = FIRST_COLOUR.exec(text)?.[0];
  if (!found) return null;
  if (found === "white") return "#ffffff";
  if (found === "black") return "#000000";
  if (found.startsWith("#")) {
    const digits = found.slice(1);
    if (![3, 4, 6, 8].includes(digits.length)) return null;
    const full = digits.length <= 4 ? [...digits].map((d) => d + d).join("") : digits;
    if (full.length === 8 && parseInt(full.slice(6), 16) / 255 < MIN_ALPHA) return null;
    return `#${full.slice(0, 6)}`;
  }
  const kind = found.slice(0, found.indexOf("("));
  const values = found.slice(found.indexOf("(") + 1, -1).split(/[\s,/]+/).filter(Boolean);
  if (values.length < 3) return null;
  if (values[3] !== undefined && part(values[3], 1) < MIN_ALPHA) return null;
  const [a, b, c] = values;
  const result = kind.startsWith("rgb")
    ? hexOf(part(a, 255), part(b, 255), part(c, 255))
    : kind.startsWith("hsl")
      ? fromHsl(parseFloat(a), parseFloat(b) / 100, parseFloat(c) / 100)
      : fromOklch(part(a, 1), part(b, 0.4), parseFloat(c));
  return /^#[0-9a-f]{6}$/.test(result) ? result : null;
}
