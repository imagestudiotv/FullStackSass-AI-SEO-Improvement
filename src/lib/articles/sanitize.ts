import sanitize from "sanitize-html";

/** Shared by server saves, previews and delivery. Browsers repair malformed
 * quotes and tags, so all HTML parsing belongs to the sanitizer library. */
export type SanitizeOptions = { siteHosts?: ReadonlySet<string> };

const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,80}$/;
const IMAGE_SIZE = /^(?:[1-9]\d{0,3}|10000)$/;
const HEADINGS = ["h2", "h3", "h4", "h5", "h6"];

/*
  RepGet's own article blocks (lib/articles/blocks): the branded graphic, the
  map card and the contact card. Inline-styled, because WordPress themes vary
  and nothing is added to the customer's stylesheet. Only INSIDE an element
  that carries data-repget-block (a <div> or <figure>) are <div>, <span>,
  <figure>, <figcaption> and style attributes kept, and each style only for
  the properties and value shapes below: colours as hex, sizes as plain
  lengths, a handful of layout keywords. No url(), no position, no
  expressions. Everywhere else an article is cleaned exactly as before: those
  tags are unwrapped (their text stays) and every style is removed.
*/
const BLOCK_ROOT = /^[a-z][a-z-]{0,30}$/;
const BLOCK_TAGS = ["div", "span", "figure", "figcaption"];
const LENGTH = String.raw`(?:0|\d{1,4}(?:\.\d{1,3})?(?:px|em|rem|%))`;
const LENGTHS = new RegExp(`^${LENGTH}(?: ${LENGTH}){0,3}$`);
const ONE_LENGTH = new RegExp(`^(?:${LENGTH}|auto)$`);
const COLOUR = /^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|transparent)$/;
const BORDER = /^(?:none|0|\d{1,2}px (?:solid|dashed) #[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?)$/;
const keywords = (...words: string[]) => [new RegExp(`^(?:${words.join("|")})$`)];
const BLOCK_STYLES: Record<string, RegExp[]> = {
  color: [COLOUR],
  "background-color": [COLOUR],
  border: [BORDER],
  "border-top": [BORDER],
  "border-bottom": [BORDER],
  "border-left": [BORDER],
  "border-right": [BORDER],
  "border-radius": [LENGTHS],
  margin: [LENGTHS],
  "margin-top": [ONE_LENGTH],
  "margin-bottom": [ONE_LENGTH],
  padding: [LENGTHS],
  width: [ONE_LENGTH],
  "max-width": [ONE_LENGTH],
  "min-width": [ONE_LENGTH],
  height: [ONE_LENGTH],
  "font-size": [ONE_LENGTH],
  "font-weight": keywords("400", "500", "600", "700", "800", "normal", "bold"),
  "line-height": [/^(?:\d(?:\.\d{1,2})?|\d{1,3}px)$/],
  "letter-spacing": [ONE_LENGTH, /^normal$/],
  "text-transform": keywords("none", "uppercase"),
  "text-decoration": keywords("none", "underline"),
  "text-align": keywords("left", "center", "right"),
  display: keywords("block", "inline-block", "flex"),
  "flex-wrap": keywords("wrap", "nowrap"),
  "flex-direction": keywords("row", "column"),
  flex: [/^\d{1,2} \d{1,2} (?:0|\d{1,4}px|auto)$/],
  gap: [LENGTHS],
  "align-items": keywords("center", "flex-start", "flex-end", "stretch", "baseline"),
  "justify-content": keywords("center", "flex-start", "flex-end", "space-between"),
  overflow: keywords("hidden"),
  "box-sizing": keywords("border-box"),
  "vertical-align": keywords("middle", "top"),
  "overflow-wrap": keywords("anywhere", "break-word"),
};
/** Tags a block may style; outside a block none keeps a style. */
const STYLED_TAGS = [...BLOCK_TAGS, "p", "a", "img", "strong"];

/** Whether a data-repget-block value marks a block's root. */
export function isBlockRoot(tag: string, value: string | undefined): boolean {
  return (tag === "div" || tag === "figure") && BLOCK_ROOT.test(value ?? "");
}

function isSiteLink(href: string, hosts?: ReadonlySet<string>): boolean {
  try {
    return hosts?.has(new URL(href, "https://relative.invalid").hostname.toLowerCase().replace(/\.$/, "")) ?? false;
  } catch {
    return false;
  }
}

export function sanitizeHtml(html: string, options: SanitizeOptions = {}): string {
  // Only presentation cleanup uses regex. Parsing, entity decoding, attribute
  // filtering, escaping and URL scheme checks belong to the library.
  const input = html.replace(/```html\s*/gi, "").replace(/```\s*$/g, "");
  // One entry per open element: whether it is a block's root (see BLOCK_STYLES).
  const open: boolean[] = [];
  return sanitize(input, {
    allowedTags: ["p", "br", "hr", ...HEADINGS, "strong", "b", "em", "i", "u", "s", "code", "pre", "ul", "ol", "li", "blockquote", "a", "img", "table", "thead", "tbody", "tr", "th", "td", ...BLOCK_TAGS],
    allowedAttributes: {
      ...Object.fromEntries(STYLED_TAGS.map((tag) => [tag, ["style"]])),
      a: ["href", "title", "target", "rel", "style"],
      img: ["src", "alt", "title", "width", "height", "loading", "decoding", "style"],
      div: ["style", "data-repget-block", "id"],
      figure: ["style", "data-repget-block", "id"],
      ...Object.fromEntries(HEADINGS.map((tag) => [tag, ["id"]])),
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: true,
    nonTextTags: ["script", "style", "iframe", "object", "embed", "noscript", "textarea", "svg", "math"],
    // Read only inside a block: everywhere else the style is removed below, before it is parsed.
    parseStyleAttributes: true,
    allowedStyles: { "*": BLOCK_STYLES },
    // Called for every tag, before transformTags, in document order; void elements close at once.
    onOpenTag: (name, attrs) => {
      open.push(isBlockRoot(name, attrs["data-repget-block"]));
    },
    onCloseTag: () => {
      open.pop();
    },
    transformTags: {
      "*": (name, attrs) => {
        let tagName = name === "h1" ? "h2" : name;
        const attribs = { ...attrs };
        if (!open.includes(true)) {
          delete attribs.style;
          delete attribs["data-repget-block"];
          // Outside a block these are unwrapped, their text kept, as they always were.
          if (BLOCK_TAGS.includes(tagName)) tagName = "repget-unwrapped";
        } else if (!isBlockRoot(tagName, attribs["data-repget-block"])) {
          delete attribs["data-repget-block"];
          // Only a block's root keeps an id (id="article-map"), so a rerun can find and replace it.
          if (tagName === "div" || tagName === "figure") delete attribs.id;
        }
        if (attribs.id && !SAFE_ID.test(attribs.id)) delete attribs.id;
        if (tagName === "img") {
          for (const key of ["width", "height"]) {
            if (attribs[key] !== undefined) {
              const value = attribs[key].trim();
              if (IMAGE_SIZE.test(value)) attribs[key] = value;
              else delete attribs[key];
            }
          }
          for (const [key, values] of [["loading", ["lazy", "eager"]], ["decoding", ["async", "sync", "auto"]]] as const) {
            if (attribs[key] !== undefined) {
              const value = attribs[key].trim().toLowerCase();
              if ((values as readonly string[]).includes(value)) attribs[key] = value;
              else delete attribs[key];
            }
          }
        }
        if (tagName === "a") {
          // Generated, never trusted from input. Delivery separately applies
          // the existing policy to recorded partner placements.
          delete attribs.target;
          delete attribs.rel;
          if (/^(?:https?:)?\/\//i.test(attribs.href ?? "") && !isSiteLink(attribs.href, options.siteHosts)) {
            attribs.target = "_blank";
            attribs.rel = "noopener nofollow";
          }
        }
        return { tagName, attribs };
      },
    },
  }).replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, "").replace(/[ \t]+\n/g, "\n").trim();
}
