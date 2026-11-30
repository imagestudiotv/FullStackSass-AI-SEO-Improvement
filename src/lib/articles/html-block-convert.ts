import { load } from "cheerio/slim";
import type { AnyNode } from "domhandler";

import { HTML_BLOCK_ATTRIBUTE, HTML_BLOCK_KIND, HTML_BLOCK_SELECTOR, splitDeclarations } from "./html-block";
import { sanitizeHtml } from "./sanitize";

/**
 * Turns pasted code - a whole page, or a <style> sheet with the markup it
 * styles by class - into an article HTML block (lib/articles/html-block.ts):
 * each element gets the declarations its rules give it, as an inline style,
 * and the result is sanitised exactly as a save would.
 *
 * What a style attribute cannot hold is left out and counted, so the editor
 * can say so: rules inside @media or @container, states (:hover, :focus) and
 * the decorations of ::before and ::after. The layout outside those rules is
 * the one kept, which is usually the narrow-screen one.
 *
 * cheerio/slim (htmlparser2), not the browser's DOMParser: the same code runs
 * in the editor and in the tests.
 */

export type ConvertedBlock = {
  /** The block, ready to insert; "" when there is nothing to show. */
  html: string;
  /** Rules a style attribute cannot carry, left out. */
  droppedRules: number;
};

/** Elements a pasted page has that are not part of a design: forms, scripts, page furniture. */
const NOT_DESIGN = "script, style, noscript, template, textarea, button, input, select, option, form, iframe, object, embed, link, meta, title, base";
/** States, which only a style sheet can express (::before and ::after are taken apart first). */
const STATEFUL = /::|:(?:hover|focus|focus-visible|focus-within|active|visited|target|checked|before|after|placeholder|selection)\b/i;
/** A ::before or ::after at the end of a selector. */
const PSEUDO_ELEMENT = /::?(before|after)\s*$/i;
/** Rules for the page itself rather than the design. */
const PAGE_LEVEL = /(^|[\s>+~,(])(html|body|:root)(?=$|[\s>+~,.#:[)])/i;

type Rule = { selectors: string[]; declarations: string[] };

/** The style rules of a sheet, outermost only; at-rule blocks are counted and skipped. */
export function parseStylesheet(css: string): { rules: Rule[]; skipped: number } {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  let skipped = 0;
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf("{", i);
    if (open === -1) break;
    const prelude = text.slice(i, open).trim();
    // Matching close, counting nested blocks and ignoring braces in strings.
    let depth = 1;
    let j = open + 1;
    let quote: string | null = null;
    for (; j < text.length && depth > 0; j += 1) {
      const ch = text[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    const body = text.slice(open + 1, j - 1);
    // A statement at-rule (@import x;) before this block belongs to no rule.
    const selectorText = prelude.slice(prelude.lastIndexOf(";") + 1).trim();
    if (selectorText.startsWith("@")) {
      skipped += (body.match(/\{/g) ?? []).length || 1;
    } else if (selectorText) {
      rules.push({ selectors: selectorText.split(",").map((s) => s.trim()).filter(Boolean), declarations: splitDeclarations(body) });
    }
    i = j;
  }
  return { rules, skipped };
}

/** [ids, classes and attributes and pseudo-classes, types], compared in order. */
function specificity(selector: string): number {
  const ids = (selector.match(/#[\w-]+/g) ?? []).length;
  const classes = (selector.match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) ?? []).length;
  const types = (selector.replace(/"[^"]*"|'[^']*'/g, "").match(/(^|[\s>+~(])[a-z][\w-]*/gi) ?? []).length;
  return ids * 1_000_000 + classes * 1_000 + types;
}

function splitDeclaration(declaration: string): [string, string] | null {
  const colon = declaration.indexOf(":");
  if (colon < 1) return null;
  return [declaration.slice(0, colon).trim().toLowerCase(), declaration.slice(colon + 1).trim()];
}

/** var(--x, fallback), with the sheet's own custom properties. */
function resolveVariables(value: string, variables: ReadonlyMap<string, string>): string {
  let out = value;
  for (let round = 0; round < 6 && /var\s*\(/i.test(out); round += 1) {
    out = out.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g, (_, name: string, fallback?: string) => variables.get(name) ?? fallback?.trim() ?? "");
  }
  return out;
}

const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");

/**
 * rgb() and rgba() as #rrggbb(aa). WordPress keeps a declaration only when no
 * bracket is left once the functions it knows are taken out, and colour
 * functions are not among them: "1px solid rgb(7 20 42 / 18%)" lost the whole
 * border there.
 */
export function colorsToHex(value: string): string {
  return value.replace(/rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/gi, (match, r: string, g: string, b: string, a?: string) => {
    const channel = (v: string) => (v.endsWith("%") ? (parseFloat(v) * 255) / 100 : parseFloat(v));
    if ([r, g, b].some((v) => Number.isNaN(parseFloat(v)))) return match;
    const alpha = a === undefined ? 1 : a.endsWith("%") ? parseFloat(a) / 100 : parseFloat(a);
    return `#${hex(channel(r))}${hex(channel(g))}${hex(channel(b))}${alpha < 1 ? hex(alpha * 255) : ""}`;
  });
}

export function convertToHtmlBlock(source: string): ConvertedBlock {
  // htmlparser2 adds no <body> to a fragment; one is given, so the content always has one home.
  const $ = load(/<body[\s>]/i.test(source) ? source : `<body>${source}</body>`);
  const sheet = parseStylesheet($("style").map((_, el) => $(el).text()).get().join("\n"));
  let droppedRules = sheet.skipped;

  const variables = new Map<string, string>();
  for (const rule of sheet.rules) {
    for (const declaration of rule.declarations) {
      const parts = splitDeclaration(declaration);
      if (parts?.[0].startsWith("--")) variables.set(parts[0], parts[1]);
    }
  }

  $(NOT_DESIGN).remove();
  const body = $("body").first();

  // Which declarations reach each element, by specificity then order.
  type Hit = { weight: number; order: number; declarations: string[]; key: string };
  const hits = new Map<AnyNode, Hit[]>();
  // ::before and ::after, by element and which: made into real elements below when they can be.
  const pseudos = new Map<AnyNode, Map<"before" | "after", Hit[]>>();
  sheet.rules.forEach((rule, order) => {
    const declarations = rule.declarations.filter((d) => !d.trim().startsWith("--"));
    if (!declarations.length) return;
    for (const selector of rule.selectors) {
      const pseudo = PSEUDO_ELEMENT.exec(selector);
      const base = pseudo ? selector.slice(0, pseudo.index).trim() || "*" : selector;
      if (STATEFUL.test(base)) {
        droppedRules += 1;
        continue;
      }
      if (PAGE_LEVEL.test(base)) continue;
      let matched;
      try {
        matched = $(base).toArray();
      } catch {
        droppedRules += 1;
        continue;
      }
      const hit = { weight: specificity(selector), order, declarations, key: `${order}:${selector}` };
      for (const element of matched) {
        if (pseudo) {
          const which = pseudo[1].toLowerCase() as "before" | "after";
          const byKind = pseudos.get(element) ?? new Map<"before" | "after", Hit[]>();
          byKind.set(which, [...(byKind.get(which) ?? []), hit]);
          pseudos.set(element, byKind);
        } else {
          hits.set(element, [...(hits.get(element) ?? []), hit]);
        }
      }
      if (pseudo && matched.length === 0) droppedRules += 1;
    }
  });

  /*
    A decoration drawn by ::before or ::after (the short line under a title)
    becomes a real, hidden-from-readers <span> in its place. Not when it is
    placed out of the flow (position:absolute, the faint circles behind a
    panel): in the flow it would push the design apart. Those are counted.
  */
  const droppedPseudo = new Set<string>();
  for (const [element, byKind] of pseudos) {
    for (const [which, list] of byKind) {
      const ordered = [...list].sort((a, b) => a.weight - b.weight || a.order - b.order);
      const last = (property: string) => {
        let value: string | undefined;
        for (const hit of ordered) for (const declaration of hit.declarations) {
          const parts = splitDeclaration(declaration);
          if (parts?.[0] === property) value = parts[1].replace(/\s*!important\s*$/i, "");
        }
        return value;
      };
      const content = last("content");
      const text = content === undefined ? null : /^(["'])([\s\S]*)\1$/.exec(content.trim())?.[2] ?? null;
      if (text === null || /absolute|fixed|sticky/i.test(last("position") ?? "") || $(element).is("img, br, hr, input")) {
        // Only rules that draw something count as lost (not a *::before box-sizing reset).
        for (const hit of list) if (hit.declarations.some((d) => /^\s*content\s*:/i.test(d))) droppedPseudo.add(hit.key);
        continue;
      }
      const span = $('<span aria-hidden="true"></span>').text(text.replace(/\\(["'\\])/g, "$1"));
      if (which === "before") $(element).prepend(span);
      else $(element).append(span);
      hits.set(span[0], list.map((hit) => ({ ...hit, declarations: hit.declarations.filter((d) => !/^\s*content\s*:/i.test(d)) })));
    }
  }
  droppedRules += droppedPseudo.size;

  body.find("*").each((_, element) => {
    const $element = $(element);
    const style = new Map<string, string>();
    const important = new Set<string>();
    const apply = (declarations: string[], fromAttribute: boolean) => {
      for (const declaration of declarations) {
        const parts = splitDeclaration(declaration);
        if (!parts) continue;
        const [property, raw] = parts;
        const isImportant = /!important\s*$/i.test(raw);
        if (important.has(property) && !isImportant && !fromAttribute) continue;
        if (isImportant) important.add(property);
        style.delete(property);
        style.set(property, colorsToHex(resolveVariables(raw.replace(/\s*!important\s*$/i, ""), variables)));
      }
    };
    for (const hit of (hits.get(element) ?? []).sort((a, b) => a.weight - b.weight || a.order - b.order)) apply(hit.declarations, false);
    apply(splitDeclarations($element.attr("style") ?? ""), true);
    const inline = [...style].filter(([, value]) => value).map(([property, value]) => `${property}:${value}`).join(";");
    if (inline) $element.attr("style", inline);
    else $element.removeAttr("style");
    $element.removeAttr("class").removeAttr("id");
  });

  // Pictures the sanitiser will take the address from (data:, javascript:), first, so their boxes go too.
  body.find("img").each((_, image) => {
    if (/^\s*$|^\s*(?!https?:)[a-z][a-z0-9+.-]*:/i.test($(image).attr("src") ?? "")) $(image).remove();
  });
  /*
    Boxes left with nothing to show once the page's furniture is gone (the
    row that held a Copy button and its status line). Deepest first, so a
    parent emptied by its children goes too. A box that draws something - a
    background, a border, a size - stays: it is a divider or a spacer.
  */
  for (const element of body.find("*").toArray().reverse()) {
    const $element = $(element);
    if ($element.is("img, br, hr") || $element.find("img, hr").length > 0 || $element.text().trim() !== "") continue;
    if (/(^|;)\s*(background|border|box-shadow|width|height|min-height|aspect-ratio)/i.test($element.attr("style") ?? "")) continue;
    $element.remove();
  }

  // Already a block (an edit of one): its own root, not a block in a block.
  const children = body.children();
  const existing = children.length === 1 && children.first().is(HTML_BLOCK_SELECTOR) ? children.first() : null;
  const inner = (existing ? existing.html() : body.html()) ?? "";
  const rootStyle = existing?.attr("style");
  const wrapped = `<div ${HTML_BLOCK_ATTRIBUTE}="${HTML_BLOCK_KIND}"${rootStyle ? ` style="${rootStyle.replace(/"/g, "&quot;")}"` : ""}>${inner}</div>`;
  // A picture the sanitiser took the address from (data:, javascript:) would show as broken.
  const check = load(sanitizeHtml(wrapped), null, false);
  check("img:not([src])").remove();
  const html = check.html().replace(/>\s+</g, (gap) => (gap.includes("\n") ? ">\n<" : gap)).trim();

  // Something to see: words or a picture.
  const hasContent = check.root().text().trim() !== "" || check("img").length > 0;
  return { html: hasContent ? html : "", droppedRules };
}

