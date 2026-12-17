import sanitize from "sanitize-html";

import { LINK_REL_ATTRIBUTE, linkRelChoice, repGetAppLink } from "./link-rel";
import { HTML_BLOCK_ATTRIBUTE, HTML_BLOCK_ATTRIBUTES, HTML_BLOCK_KIND, HTML_BLOCK_TAGS, filterBlockStyle, splitDeclarations } from "./html-block";

/** Shared by server saves, previews and delivery. Browsers repair malformed
 * quotes and tags, so all HTML parsing belongs to the sanitizer library. */
export type SanitizeOptions = {
  siteHosts?: ReadonlySet<string>;
  /**
   * RepGet's own blog (lib/blog/post-fields.ts on save, components/
   * blog-article.tsx when drawn): every link is followed (client, 2026-12-08:
   * "all links dofollow", old posts included - the drawing-time sanitise
   * covers those). A link to another site still opens in a new tab with
   * rel="noopener" (and "noreferrer" when it had it). The one exception is
   * the administrator's, per link: data-link-rel="nofollow" or "sponsored"
   * (the blog editor's link menu) is kept and written into rel.
   * Never for customers' articles, Network posts or anything a user wrote:
   * those keep "noopener nofollow".
   */
  followAllLinks?: boolean;
};

export { LINK_REL_ATTRIBUTE, LINK_REL_CHOICES, linkRelChoice, type LinkRelChoice } from "./link-rel";

const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,80}$/;
const IMAGE_SIZE = /^(?:[1-9]\d{0,3}|10000)$/;
const HEADINGS = ["h2", "h3", "h4", "h5", "h6"];

/*
  RepGet's own article blocks (lib/articles/blocks): the branded graphic, the
  map card, the contact card and the header and footer banners (an <aside>
  root with its accessible name, aria-label). Inline-styled, because WordPress themes vary
  and nothing is added to the customer's stylesheet. Only INSIDE an element
  that carries data-repget-block (a <div>, <figure> or <aside>) are <div>, <span>,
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

/** Elements that may be a block's root: a box, a figure, or a banner's <aside>. */
const ROOT_TAGS: ReadonlySet<string> = new Set(["div", "figure", "aside"]);

/** Whether a data-repget-block value marks a block's root. */
export function isBlockRoot(tag: string, value: string | undefined): boolean {
  return ROOT_TAGS.has(tag) && BLOCK_ROOT.test(value ?? "");
}

/** Whether the text being cleaned has an element with this id (SAFE_ID characters only, so it needs no escaping). */
function hasId(html: string, id: string): boolean {
  return new RegExp(String.raw`\sid\s*=\s*["']?${id}["'\s>]`).test(html);
}

function isSiteLink(href: string, hosts?: ReadonlySet<string>): boolean {
  try {
    return hosts?.has(new URL(href, "https://relative.invalid").hostname.toLowerCase().replace(/\.$/, "")) ?? false;
  } catch {
    return false;
  }
}

const ARTICLE_TAGS = ["p", "br", "hr", ...HEADINGS, "strong", "b", "em", "i", "u", "s", "code", "pre", "ul", "ol", "li", "blockquote", "a", "img", "table", "thead", "tbody", "tr", "th", "td"];
const ARTICLE_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  a: ["href", "title", "target", "rel"],
  img: ["src", "alt", "title", "width", "height", "loading", "decoding"],
  ...Object.fromEntries(HEADINGS.map((tag) => [tag, ["id"]])),
};
/** Inside one of RepGet's own blocks: the article's attributes, plus a style on STYLED_TAGS. */
const OWN_BLOCK_ATTRIBUTES: Readonly<Record<string, readonly string[]>> = {
  ...ARTICLE_ATTRIBUTES,
  ...Object.fromEntries(STYLED_TAGS.map((tag) => [tag, [...(ARTICLE_ATTRIBUTES[tag] ?? []), "style"]])),
};
const ALL_TAGS = [...new Set([...ARTICLE_TAGS, ...BLOCK_TAGS, ...HTML_BLOCK_TAGS])];
/** The union; transformTags narrows it to the article's or the block's list. */
const ALL_ATTRIBUTES = Object.fromEntries(
  ALL_TAGS.map((tag) => [
    tag,
    [
      ...new Set([
        ...(ARTICLE_ATTRIBUTES[tag] ?? []),
        ...(OWN_BLOCK_ATTRIBUTES[tag] ?? []),
        ...(HTML_BLOCK_ATTRIBUTES[tag] ?? []),
        ...HTML_BLOCK_ATTRIBUTES["*"],
        ...(ROOT_TAGS.has(tag) ? [HTML_BLOCK_ATTRIBUTE, "id", "aria-label"] : []),
        // Set only by the link rule below, in the blog's mode.
        ...(tag === "a" ? [LINK_REL_ATTRIBUTE] : []),
      ]),
    ],
  ]),
);
const ARTICLE_TAG_SET = new Set<string>(ARTICLE_TAGS);
/** A banner's <aside> only as its root: inside a block it is a box like any other (a <div>). */
const OWN_BLOCK_TAG_SET = new Set<string>([...ARTICLE_TAGS, ...BLOCK_TAGS, "aside"]);
const HTML_BLOCK_TAG_SET = new Set<string>(HTML_BLOCK_TAGS);

function pick(attribs: Record<string, string>, allowed: readonly string[] = []): Record<string, string> {
  return Object.fromEntries(Object.entries(attribs).filter(([key]) => allowed.includes(key)));
}

/**
 * A style in one of RepGet's own blocks: each declaration kept only when its
 * property is in BLOCK_STYLES and its value matches one of that property's
 * shapes. Written as "prop:value" joined by ";", as the library writes it.
 */
function filterOwnBlockStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of splitDeclarations(style)) {
    const colon = declaration.indexOf(":");
    if (colon <= 0) continue;
    const prop = declaration.slice(0, colon).trim();
    let value = declaration.slice(colon + 1).trim();
    const important = /\s*!important$/i.test(value);
    if (important) value = value.replace(/\s*!important$/i, "");
    const shapes = Object.hasOwn(BLOCK_STYLES, prop) ? BLOCK_STYLES[prop] : undefined;
    if (shapes?.some((shape) => shape.test(value))) kept.push(`${prop}:${value}${important ? " !important" : ""}`);
  }
  return kept.join(";");
}

/** The kind of block a tag opens, or null. A customer's HTML block is a <div> only. */
function blockKind(tag: string, value: string | undefined): string | null {
  if (value === HTML_BLOCK_KIND) return tag === "div" ? HTML_BLOCK_KIND : null;
  return isBlockRoot(tag, value) ? (value ?? null) : null;
}

export function sanitizeHtml(html: string, options: SanitizeOptions = {}): string {
  // Only presentation cleanup uses regex. Parsing, entity decoding, attribute
  // filtering, escaping and URL scheme checks belong to the library.
  const input = html.replace(/```html\s*/gi, "").replace(/```\s*$/g, "");
  /*
    Where the parser is relative to a block: 0 outside one, otherwise how many
    elements are open inside it, the block's own root being 1. Counted in the
    library's open and close callbacks, which see every tag (void elements and
    implied closes too) before it is transformed. Blocks do not nest: a marker
    inside a block is an ordinary box.
      - kind "html" (lib/articles/html-block.ts): code the customer pasted,
        kept by that file's broader style rules.
      - any other kind (lib/articles/blocks): RepGet's own map, contact and
        graphic cards, kept by BLOCK_STYLES.
  */
  let blockDepth = 0;
  let kind: string | null = null;
  let openingBlock = false;
  const allowedHere = () => (blockDepth === 0 ? ARTICLE_TAG_SET : kind === HTML_BLOCK_KIND ? HTML_BLOCK_TAG_SET : OWN_BLOCK_TAG_SET);
  return sanitize(input, {
    /*
      The article's tags outside a block, the block's inside one. The library
      only asks allowedTags.indexOf (once per tag, after its transform), so
      the answer can depend on where the parser is. Renaming a tag to one no
      list holds would have done the same, but the library then gives the
      dropped tag's name to the next closing tag at that depth.
    */
    allowedTags: Object.assign([...ALL_TAGS], {
      indexOf: (name: string) => (allowedHere().has(name) ? 0 : -1),
    }),
    allowedAttributes: ALL_ATTRIBUTES,
    onOpenTag: (name, attribs) => {
      // Always about this tag: its transform, if any, runs right after.
      openingBlock = false;
      if (blockDepth > 0) blockDepth += 1;
      else {
        const opened = blockKind(name, attribs[HTML_BLOCK_ATTRIBUTE]);
        if (opened) {
          blockDepth = 1;
          kind = opened;
          openingBlock = true;
        }
      }
    },
    onCloseTag: () => {
      if (blockDepth > 0) blockDepth -= 1;
      if (blockDepth === 0) kind = null;
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: true,
    nonTextTags: ["script", "style", "iframe", "object", "embed", "noscript", "textarea", "svg", "math"],
    // Styles are filtered below, by the block's own rules; nothing outside a block keeps one.
    parseStyleAttributes: false,
    transformTags: {
      "*": (name, attrs) => {
        const root = openingBlock;
        openingBlock = false;
        let tagName = name === "h1" ? "h2" : name;
        let attribs: Record<string, string>;
        if (root && kind === HTML_BLOCK_KIND) {
          attribs = { [HTML_BLOCK_ATTRIBUTE]: HTML_BLOCK_KIND };
          const style = filterBlockStyle(attrs.style ?? "", { root: true });
          if (style) attribs.style = style;
          return { tagName, attribs };
        }
        if (blockDepth > 0 && kind === HTML_BLOCK_KIND) {
          // A block's title is not a section of the article.
          if (/^h[1-6]$/.test(tagName)) tagName = "p";
          // A tag the block may not hold (a table, code) is unwrapped by allowedTags.
          if (!HTML_BLOCK_TAG_SET.has(tagName)) return { tagName, attribs: {} };
          attribs = pick(attrs, [...HTML_BLOCK_ATTRIBUTES["*"], ...(HTML_BLOCK_ATTRIBUTES[tagName] ?? [])]);
          if (attribs.style !== undefined) {
            const style = filterBlockStyle(attribs.style);
            if (style) attribs.style = style;
            else delete attribs.style;
          }
          if (attribs["aria-hidden"] !== undefined && attribs["aria-hidden"] !== "true") delete attribs["aria-hidden"];
        } else if (blockDepth > 0) {
          // RepGet's own card. Only its root keeps the marker and an id (id="article-map"), so a rerun can find and replace it.
          if (!OWN_BLOCK_TAG_SET.has(tagName)) return { tagName, attribs: {} };
          // An <aside> below the root is an ordinary box: one landmark per banner.
          if (tagName === "aside" && !root) tagName = "div";
          // The root's accessible name (a banner's "From Brightframe Studio").
          const boxes = ROOT_TAGS.has(tagName) ? ["style", ...(root ? [HTML_BLOCK_ATTRIBUTE, "id", "aria-label"] : [])] : [];
          attribs = pick(attrs, [...(OWN_BLOCK_ATTRIBUTES[tagName] ?? []), ...boxes]);
          // An arrow or a dot that is only seen (a banner's button).
          if (tagName === "span" && attrs["aria-hidden"] === "true") attribs["aria-hidden"] = "true";
          if (attribs.style !== undefined) {
            const style = filterOwnBlockStyle(attribs.style);
            if (style) attribs.style = style;
            else delete attribs.style;
          }
        } else {
          // Outside a block, exactly as before: layout boxes unwrapped (allowedTags), no styles.
          if (!ARTICLE_TAG_SET.has(tagName)) return { tagName, attribs: {} };
          attribs = pick(attrs, ARTICLE_ATTRIBUTES[tagName]);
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
          const choice = options.followAllLinks ? linkRelChoice(attrs[LINK_REL_ATTRIBUTE]) : null;
          const noreferrer = /(?:^|\s)noreferrer(?:\s|$)/i.test(attrs.rel ?? "");
          delete attribs.target;
          delete attribs.rel;
          delete attribs[LINK_REL_ATTRIBUTE];
          /*
            A customer's article never links into RepGet's app: a section
            link copied from one of its pages (link-rel.ts) is "#section"
            again, and any other such address goes, its words stay. toc.ts
            fixSectionLinks does more, where a whole article is saved.
          */
          const app = options.followAllLinks ? null : repGetAppLink(attribs.href);
          if (app) {
            if (app.fragment && SAFE_ID.test(app.fragment) && hasId(input, app.fragment)) attribs.href = `#${app.fragment}`;
            else delete attribs.href;
          }
          const outside = /^(?:https?:)?\/\//i.test(attribs.href ?? "") && !isSiteLink(attribs.href, options.siteHosts);
          if (!options.followAllLinks) {
            if (outside) {
              attribs.target = "_blank";
              attribs.rel = "noopener nofollow";
            }
          } else {
            // RepGet's blog: followed, unless the administrator marked this one link.
            const rel = [outside ? "noopener" : null, outside && noreferrer ? "noreferrer" : null, choice].filter(Boolean).join(" ");
            if (outside) attribs.target = "_blank";
            if (rel) attribs.rel = rel;
            if (choice) attribs[LINK_REL_ATTRIBUTE] = choice;
          }
        }
        return { tagName, attribs };
      },
    },
  }).replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, "").replace(/[ \t]+\n/g, "\n").trim();
}
