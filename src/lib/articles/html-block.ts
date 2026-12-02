/**
 * The article "HTML block": a designed piece (a banner, an offer box) pasted
 * as code and kept with its look.
 *
 * Everywhere else in an article the sanitiser strips styles, classes and
 * layout boxes, so the customer's theme styles the text as its own. A block
 * is the one exception: a <div data-repget-block="html"> whose contents keep
 * inline styles from a fixed list of properties.
 *
 * Inline styles only, never a <style> sheet. The WordPress plugin stores the
 * body through wp_kses_post, which drops <style> elements (and so does
 * WordPress for anyone without the unfiltered_html capability), while it keeps
 * style attributes. A sheet would also reach outside the block and restyle
 * the customer's page, or RepGet's own. html-block-convert.ts turns pasted
 * <style>-and-class code into this form.
 *
 * No scripts, event handlers, url() or positioning: the block can look like
 * anything inside its own box and nothing outside it.
 */

export const HTML_BLOCK_ATTRIBUTE = "data-repget-block";
export const HTML_BLOCK_KIND = "html";
export const HTML_BLOCK_SELECTOR = `div[${HTML_BLOCK_ATTRIBUTE}="${HTML_BLOCK_KIND}"]`;

/**
 * RepGet's own designed blocks (lib/articles/blocks/cards.ts): the map card,
 * the contact card's box, the branded graphic's figure and the header and
 * footer banners' <aside> (blocks/banner.ts) - any root that carries the
 * marker and is not the customer's HTML block. The editor keeps each as one
 * piece (components/html-block-editor.tsx, DesignedBlock) so a customer's
 * edit elsewhere in the article does not turn it into plain text; the
 * server's sanitiser still decides what of it is kept (sanitize.ts,
 * BLOCK_STYLES).
 */
export const DESIGNED_BLOCK_SELECTOR = `div[${HTML_BLOCK_ATTRIBUTE}]:not([${HTML_BLOCK_ATTRIBUTE}="${HTML_BLOCK_KIND}"]), figure[${HTML_BLOCK_ATTRIBUTE}], aside[${HTML_BLOCK_ATTRIBUTE}]`;
/**
 * Tags a block may hold. Headings are not among them: the block's title is
 * not a section of the article, and an <h2> in it would join the contents
 * list and the heading counts. They become paragraphs, keeping their style.
 */
export const HTML_BLOCK_TAGS = [
  "div", "span", "aside", "section", "header", "footer", "figure", "figcaption",
  "p", "strong", "b", "em", "i", "u", "s", "small", "sub", "sup", "br", "hr",
  "ul", "ol", "li", "a", "img", "blockquote",
] as const;

/** Attributes, besides style, a block's elements may keep. */
export const HTML_BLOCK_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  "*": ["style", "lang", "dir", "title", "aria-label", "aria-hidden"],
  a: ["href"],
  img: ["src", "alt", "width", "height", "loading", "decoding"],
};

const PROPERTIES = new Set([
  "color", "background", "background-color", "background-image", "opacity",
  "border", "border-top", "border-right", "border-bottom", "border-left",
  "border-color", "border-style", "border-width", "border-radius",
  "border-top-left-radius", "border-top-right-radius", "border-bottom-left-radius", "border-bottom-right-radius",
  "box-sizing", "box-shadow", "outline",
  "display", "flex", "flex-direction", "flex-wrap", "flex-flow", "flex-grow", "flex-shrink", "flex-basis",
  "align-items", "align-content", "align-self", "justify-content", "justify-items", "justify-self",
  "place-items", "place-content", "gap", "row-gap", "column-gap",
  "grid-template-columns", "grid-template-rows", "grid-column", "grid-row", "order",
  "width", "min-width", "max-width", "height", "min-height", "max-height", "aspect-ratio",
  "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "font", "font-family", "font-size", "font-weight", "font-style", "line-height", "letter-spacing",
  "text-align", "text-decoration", "text-transform", "text-wrap", "text-shadow", "white-space",
  "word-break", "overflow-wrap", "vertical-align", "list-style", "list-style-type",
  "overflow", "overflow-x", "overflow-y", "position", "isolation", "clip-path",
  "container-type", "container-name", "object-fit",
]);

/** Never in a value: anything that loads, runs or escapes the declaration. */
const UNSAFE_VALUE = /url\s*\(|image-set\s*\(|expression\s*\(|javascript:|vbscript:|behavior|binding|@import|[\\<>{};]|\/\*/i;

/** Splits "a:b; c:d" on the semicolons outside brackets and quotes. */
export function splitDeclarations(style: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < style.length; i += 1) {
    const ch = style[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === ";" && depth === 0) {
      out.push(style.slice(start, i));
      start = i + 1;
    }
  }
  out.push(style.slice(start));
  return out.map((part) => part.trim()).filter(Boolean);
}

/**
 * The declarations of a block element's style that are kept, normalised to
 * "property:value" joined by ";". `root` is the block's own <div>: it may not
 * pull itself over the text around it, and it clips its contents to its box.
 */
export function filterBlockStyle(style: string, options: { root?: boolean } = {}): string {
  const kept = new Map<string, string>();
  for (const declaration of splitDeclarations(style)) {
    const colon = declaration.indexOf(":");
    if (colon < 1) continue;
    const property = declaration.slice(0, colon).trim().toLowerCase();
    const value = declaration.slice(colon + 1).trim().replace(/\s*!important$/i, "").replace(/\s+/g, " ");
    if (!PROPERTIES.has(property) || !value || value.length > 300 || UNSAFE_VALUE.test(value)) continue;
    // An unresolved variable has no value on the customer's site.
    if (/var\s*\(/i.test(value)) continue;
    if (property === "position" && !/^(static|relative)$/i.test(value)) continue;
    if (options.root && property.startsWith("margin") && /(^|\s)-/.test(value)) continue;
    if (options.root && property.startsWith("overflow")) continue;
    // Later declarations win, as in a style attribute.
    kept.delete(property);
    kept.set(property, value);
  }
  if (options.root) kept.set("overflow", "hidden");
  return [...kept].map(([property, value]) => `${property}:${value}`).join(";");
}
