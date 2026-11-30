import sanitize from "sanitize-html";

import { HTML_BLOCK_ATTRIBUTE, HTML_BLOCK_ATTRIBUTES, HTML_BLOCK_KIND, HTML_BLOCK_TAGS, filterBlockStyle } from "./html-block";

/** Shared by server saves, previews and delivery. Browsers repair malformed
 * quotes and tags, so all HTML parsing belongs to the sanitizer library. */
export type SanitizeOptions = { siteHosts?: ReadonlySet<string> };

const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,80}$/;
const IMAGE_SIZE = /^(?:[1-9]\d{0,3}|10000)$/;
const HEADINGS = ["h2", "h3", "h4", "h5", "h6"];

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
const ALL_TAGS = [...new Set([...ARTICLE_TAGS, ...HTML_BLOCK_TAGS])];
/** The union; transformTags narrows it to the article's or the block's list. */
const ALL_ATTRIBUTES = Object.fromEntries(
  ALL_TAGS.map((tag) => [tag, [...new Set([...(ARTICLE_ATTRIBUTES[tag] ?? []), ...(HTML_BLOCK_ATTRIBUTES[tag] ?? []), ...HTML_BLOCK_ATTRIBUTES["*"], ...(tag === "div" ? [HTML_BLOCK_ATTRIBUTE] : [])])]]),
);
const ARTICLE_TAG_SET = new Set<string>(ARTICLE_TAGS);
const BLOCK_TAG_SET = new Set<string>(HTML_BLOCK_TAGS);

function pick(attribs: Record<string, string>, allowed: readonly string[] = []): Record<string, string> {
  return Object.fromEntries(Object.entries(attribs).filter(([key]) => allowed.includes(key)));
}

export function sanitizeHtml(html: string, options: SanitizeOptions = {}): string {
  // Only presentation cleanup uses regex. Parsing, entity decoding, attribute
  // filtering, escaping and URL scheme checks belong to the library.
  const input = html.replace(/```html\s*/gi, "").replace(/```\s*$/g, "");
  /*
    Where the parser is relative to an HTML block (lib/articles/html-block.ts):
    0 outside one, otherwise how many elements are open inside it, the block's
    own <div> being 1. Counted in the library's open and close callbacks, which
    see every tag (void elements and implied closes too) before it is
    transformed.
  */
  let blockDepth = 0;
  let openingBlock = false;
  return sanitize(input, {
    /*
      The article's tags outside a block, the block's inside one. The library
      only asks allowedTags.indexOf (once per tag, after its transform), so
      the answer can depend on where the parser is. Renaming a tag to one no
      list holds would have done the same, but the library then gives the
      dropped tag's name to the next closing tag at that depth.
    */
    allowedTags: Object.assign([...ALL_TAGS], {
      indexOf: (name: string) => ((blockDepth > 0 ? BLOCK_TAG_SET : ARTICLE_TAG_SET).has(name) ? 0 : -1),
    }),
    allowedAttributes: ALL_ATTRIBUTES,
    onOpenTag: (name, attribs) => {
      // Always about this tag: its transform, if any, runs right after.
      openingBlock = false;
      if (blockDepth > 0) blockDepth += 1;
      else if (name === "div" && attribs[HTML_BLOCK_ATTRIBUTE] === HTML_BLOCK_KIND) {
        blockDepth = 1;
        openingBlock = true;
      }
    },
    onCloseTag: () => {
      if (blockDepth > 0) blockDepth -= 1;
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"] },
    allowProtocolRelative: true,
    nonTextTags: ["script", "style", "iframe", "object", "embed", "noscript", "textarea", "svg", "math"],
    parseStyleAttributes: false,
    transformTags: {
      "*": (name, attrs) => {
        const root = openingBlock;
        openingBlock = false;
        let tagName = name === "h1" ? "h2" : name;
        let attribs: Record<string, string>;
        if (root) {
          attribs = { [HTML_BLOCK_ATTRIBUTE]: HTML_BLOCK_KIND };
          const style = filterBlockStyle(attrs.style ?? "", { root: true });
          if (style) attribs.style = style;
          return { tagName, attribs };
        }
        if (blockDepth > 0) {
          // A block's title is not a section of the article.
          if (/^h[1-6]$/.test(tagName)) tagName = "p";
          // A tag the block may not hold (a table, code) is unwrapped by allowedTags.
          if (!BLOCK_TAG_SET.has(tagName)) return { tagName, attribs: {} };
          attribs = pick(attrs, [...HTML_BLOCK_ATTRIBUTES["*"], ...(HTML_BLOCK_ATTRIBUTES[tagName] ?? [])]);
          if (attribs.style !== undefined) {
            const style = filterBlockStyle(attribs.style);
            if (style) attribs.style = style;
            else delete attribs.style;
          }
          if (attribs["aria-hidden"] !== undefined && attribs["aria-hidden"] !== "true") delete attribs["aria-hidden"];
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
