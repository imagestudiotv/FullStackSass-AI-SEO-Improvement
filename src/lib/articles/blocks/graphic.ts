/**
 * The branded graphic's content (Daniel's benchmark, g1-rates-graphic.png:
 * "Airport transfer rates and fees", $83-$1,670, $25, $20, $17.25): ONE set
 * of the business's own numbers or steps, from its facts sheet.
 *
 * A model chooses which facts fit the article (lib/articles/blocks/plan.ts);
 * nothing it writes is taken on trust. This is the check, and it is strict:
 *
 *  - every value must be written, word for word, in the fact it names;
 *  - every number anywhere in the graphic - title, labels, values - must be
 *    written in the facts it was given;
 *  - a step must say what its fact says (most of its words are in it).
 *
 * Anything that fails drops the whole graphic: a graphic with a wrong price
 * on a customer's site is worse than none. No fitting facts, no graphic.
 */

export type GraphicKind = "bars" | "steps";

export type GraphicItem = { label: string; value: string | null };

export type GraphicSpec = { title: string; kind: GraphicKind; items: GraphicItem[] };

/** What the model proposed: each item names the fact (by its number in the list it was given) it comes from. */
export type GraphicCandidate = {
  title: string;
  kind: string;
  items: { label: string; value: string | null; fact: number }[];
};

const LIMITS = { bars: [2, 6], steps: [3, 6] } as const;

/** Compared as written, give or take case, spacing and the kind of dash. */
export function comparable(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‐-―−]/g, "-")
    .replace(/[  \s]+/g, " ")
    .replace(/\s*-\s*/g, "-")
    .trim();
}

/** The numbers in a text, as written: "$1,670" gives "1,670"; "17.25" stays one number. */
export function numbersIn(text: string): string[] {
  return comparable(text).match(/\d(?:[\d.,]*\d)?/g) ?? [];
}

/** Every number in `text` is written in `source`, as a whole number (12 is not found in 120). */
export function numbersGrounded(text: string, source: string): boolean {
  const known = new Set(numbersIn(source));
  return numbersIn(text).every((n) => known.has(n));
}

/**
 * The value is written in the fact: word for word, or as a range whose two
 * ends each are ("from $83 to $1,670" shown as "$83 – $1,670").
 */
export function writtenIn(value: string, fact: string): boolean {
  const [v, f] = [comparable(value), comparable(fact)];
  if (!numbersGrounded(value, fact)) return false;
  if (f.includes(v)) return true;
  const ends = v.split("-");
  return ends.length === 2 && ends.every((end) => end.length > 0 && /\d/.test(end) && f.includes(end));
}

const words = (text: string) => comparable(text).match(/\p{L}{4,}/gu) ?? [];

/** A grounded graphic, or null. `facts` is the list the model was given, in the same order. */
export function groundGraphic(candidate: GraphicCandidate | null | undefined, facts: readonly string[]): GraphicSpec | null {
  if (!candidate || (candidate.kind !== "bars" && candidate.kind !== "steps")) return null;
  const kind: GraphicKind = candidate.kind;
  const title = candidate.title?.replace(/\s+/g, " ").trim();
  if (!title || title.length > 80) return null;
  const items = Array.isArray(candidate.items) ? candidate.items : [];
  const [min, max] = LIMITS[kind];
  if (items.length < min || items.length > max) return null;

  const used = items.map((item) => (Number.isInteger(item.fact) && item.fact >= 0 && item.fact < facts.length ? facts[item.fact] : null));
  if (used.some((fact) => fact === null)) return null;
  const source = (used as string[]).join("\n");
  if (!numbersGrounded(title, source)) return null;

  const grounded: GraphicItem[] = [];
  for (const [i, item] of items.entries()) {
    const fact = used[i] as string;
    const label = item.label?.replace(/\s+/g, " ").trim();
    const value = item.value?.replace(/\s+/g, " ").trim() || null;
    if (!label || label.length > (kind === "bars" ? 48 : 90)) return null;
    if (!numbersGrounded(label, source)) return null;
    if (value && (value.length > 32 || !writtenIn(value, fact))) return null;
    if (kind === "bars" && (!value || numbersIn(value).length === 0)) return null;
    if (kind === "steps") {
      const said = words(label);
      const inFact = new Set(words(fact));
      if (said.length > 0 && said.filter((w) => inFact.has(w)).length * 2 < said.length) return null;
    }
    grounded.push({ label, value });
  }
  return { title, kind, items: grounded };
}

/** A value's size, for a bar: its largest number ("$83-$1,670" is 1670). Null without one. */
export function magnitude(value: string): number | null {
  const sizes = numbersIn(value).map((n) => {
    // 1,670 and 1.670 as thousands; 17.25 and 17,25 as decimals.
    if (/^\d{1,3}(?:[.,]\d{3})+$/.test(n)) return Number(n.replace(/[.,]/g, ""));
    return Number(n.replace(",", "."));
  });
  const valid = sizes.filter((n) => Number.isFinite(n));
  return valid.length ? Math.max(...valid) : null;
}

/** What a value is counted in, without its number: "$25", "$17.25" and "$83 – $1,670" are all "$". */
function unit(value: string): string {
  const rest = comparable(value).replace(/\d(?:[\d.,]*\d)?/g, " ").split(/[\s-]+/).filter(Boolean);
  return [...new Set(rest)].sort().join(" ");
}

/**
 * Each bar's length, 0-1. Proportional only when every value is in the same
 * unit ($ with $, minutes with minutes): bars comparing a price with a
 * duration would draw a comparison that is not there, so those are all full.
 */
export function barLengths(items: readonly GraphicItem[]): number[] {
  const sizes = items.map((item) => (item.value ? magnitude(item.value) : null));
  const units = new Set(items.map((item) => unit(item.value ?? "")));
  const largest = Math.max(...sizes.map((n) => n ?? 0));
  if (units.size !== 1 || largest <= 0 || sizes.some((n) => n === null)) return items.map(() => 1);
  return sizes.map((n) => (n as number) / largest);
}

/** The graphic in words: its title and every row. */
export function graphicAltText(spec: GraphicSpec): string {
  const rows = spec.items.map((item, i) =>
    spec.kind === "steps" ? `${i + 1}. ${item.label}${item.value ? ` (${item.value})` : ""}` : `${item.label}: ${item.value}`,
  );
  return `${spec.title}. ${rows.join("; ")}`;
}

/** The graphic's alt text: its title and every row, so a reader who cannot see it gets the same facts. */
export function graphicAlt(spec: GraphicSpec): string {
  return graphicAltText(spec).slice(0, 300);
}
