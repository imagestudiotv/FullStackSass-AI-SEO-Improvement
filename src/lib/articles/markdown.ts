import { load } from "cheerio";

import { sanitizeHtml } from "@/lib/articles/sanitize";

/**
 * An article's HTML as Markdown (GitHub flavour: tables, strikethrough), for
 * the "Markdown file" download (15 Dec 2026: a customer's blog takes Markdown
 * only). The HTML is cleaned by sanitizeHtml first, so only its tags arrive
 * here. RepGet's own blocks (banner, contact card, graphic) keep their text,
 * links and pictures; their design has no Markdown form.
 */

/** The parts of a parsed node this file reads (cheerio's own type lives in a package we do not depend on). */
type Node = { type: string; name?: string; data?: string; attribs?: Record<string, string>; children?: Node[] };

const BLOCKS = new Set([
  "p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "pre", "hr", "table", "thead", "tbody", "tr", "th", "td",
  "div", "aside", "section", "header", "footer", "figure", "figcaption",
]);

const isBlock = (node: Node) => node.type === "tag" && BLOCKS.has(node.name ?? "");
const childrenOf = (node: Node) => node.children ?? [];
const rawText = (node: Node): string => (node.type === "text" ? (node.data ?? "") : childrenOf(node).map(rawText).join(""));
/** White space as HTML shows it; a non-breaking space is kept. */
const collapse = (text: string) => text.replace(/[ \t\r\n\f]+/g, " ");

/** Characters that would otherwise start formatting, a link or an HTML tag. */
function escapeText(text: string): string {
  return text
    .replace(/[\\`*[\]<]/g, "\\$&")
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, "\\_")
    .replace(/~~/g, "\\~\\~")
    .replace(/&(?=#?[a-z0-9]+;)/gi, "\\&");
}

/** A line of text that would otherwise read as a heading, list, quote or rule. */
function escapeLineStart(line: string): string {
  return line
    .replace(/^(\s*)(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|-{3,}\s*$|={2,}\s*$)/, "$1\\$2")
    .replace(/^(\s*\d{1,9})([.)])(?=\s|$)/, "$1\\$2");
}

/** An address inside (...): the characters that would end it are encoded. */
function address(url: string): string {
  return url.trim().replace(/[\s()<>\\]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
}

/** **text**, with any outer white space moved outside: "** text**" is not bold. */
function wrap(inner: string, mark: string): string {
  const [, before, body, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
  return body ? `${before}${mark}${body}${mark}${after}` : inner;
}

type Marks = { strong?: boolean; em?: boolean; link?: boolean };

function inline(nodes: Node[], marks: Marks = {}): string {
  let out = "";
  for (const node of nodes) {
    if (node.type === "text") {
      out += escapeText(collapse(node.data ?? ""));
      continue;
    }
    if (node.type !== "tag") continue;
    const inside = (more: Marks = {}) => inline(childrenOf(node), { ...marks, ...more });
    switch (node.name) {
      case "br":
        out = `${out.replace(/ +$/, "")}  \n`;
        break;
      case "strong":
      case "b":
        out += marks.strong ? inside() : wrap(inside({ strong: true }), "**");
        break;
      case "em":
      case "i":
        out += marks.em ? inside() : wrap(inside({ em: true }), "*");
        break;
      case "s":
        out += wrap(inside(), "~~");
        break;
      case "code": {
        const code = collapse(rawText(node)).trim();
        if (!code) break;
        const fence = "`".repeat(longestRun(code) + 1);
        const pad = code.startsWith("`") || code.endsWith("`") ? " " : "";
        out += `${fence}${pad}${code}${pad}${fence}`;
        break;
      }
      case "a": {
        const href = node.attribs?.href;
        const text = inside({ link: true });
        const label = text.trim().replace(/\s*\n\s*/g, " ");
        if (!href || marks.link || !label) out += text;
        else out += `${/^\s/.test(text) ? " " : ""}[${label}](${address(href)})${/\s$/.test(text) ? " " : ""}`;
        break;
      }
      case "img": {
        const src = node.attribs?.src;
        if (src) out += `![${escapeText(collapse(node.attribs?.alt ?? "").trim())}](${address(src)})`;
        break;
      }
      default:
        // A box inside a line (a card that is one link): its words stay words.
        out += isBlock(node) && out && !/\s$/.test(out) ? ` ${inside()}` : inside();
        if (isBlock(node)) out += " ";
    }
  }
  return out;
}

const longestRun = (text: string) => Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));

/** One paragraph: no space around its lines, and no line that starts something else. */
function paragraph(nodes: Node[], marks: Marks = {}): string {
  return inline(nodes, marks)
    .replace(/^(?:\s*\n)+/, "")
    .trim()
    .split("\n")
    .map((line, index, lines) => {
      const text = escapeLineStart(line.trim());
      return index < lines.length - 1 && text ? `${text}  ` : text;
    })
    .join("\n");
}

/** One line: headings and table cells cannot hold a line break. */
const oneLine = (nodes: Node[], marks?: Marks) => inline(nodes, marks).replace(/\s*\n\s*/g, " ").replace(/ {2,}/g, " ").trim();

const indent = (text: string, by: string) => text.replace(/\n(?!\n|$)/g, `\n${by}`);

function list(node: Node): string {
  const items = childrenOf(node).filter((child) => child.name === "li");
  const rendered = items.map((item) => blocks(childrenOf(item))).filter((parts) => parts.length > 0);
  // A list whose items hold several paragraphs needs blank lines; a nested list does not.
  const isNested = (part: string) => /^(?:- |\d+\. )/.test(part);
  const loose = rendered.some((parts) => parts.slice(1).some((part) => !isNested(part)));
  return rendered
    .map((parts, index) => {
      const marker = node.name === "ol" ? `${index + 1}. ` : "- ";
      return marker + indent(parts.join(loose ? "\n\n" : "\n"), " ".repeat(marker.length));
    })
    .join(loose ? "\n\n" : "\n");
}

function table(node: Node): string {
  const rows: Node[] = [];
  const collect = (parent: Node) => {
    for (const child of childrenOf(parent)) {
      if (child.name === "tr") rows.push(child);
      else if (child.name === "thead" || child.name === "tbody") collect(child);
    }
  };
  collect(node);
  const cells = rows
    .map((row) => childrenOf(row).filter((cell) => cell.name === "th" || cell.name === "td").map((cell) => oneLine(childrenOf(cell)).replace(/\|/g, "\\|")))
    .filter((row) => row.length > 0);
  if (cells.length === 0) return "";
  const width = Math.max(...cells.map((row) => row.length));
  const line = (row: string[]) => `| ${Array.from({ length: width }, (_, index) => row[index] ?? "").join(" | ")} |`;
  // Markdown always has a header row: the table's first one.
  const [head, ...body] = cells;
  return [line(head), line(Array.from({ length: width }, () => "---")), ...body.map(line)].join("\n");
}

function block(node: Node): string[] {
  const children = childrenOf(node);
  switch (node.name) {
    case "h1":
    case "h2":
    case "h3":
    case "h4":
    case "h5":
    case "h6": {
      const text = oneLine(children, { strong: true });
      return text ? [`${"#".repeat(Number(node.name[1]))} ${text}`] : [];
    }
    case "ul":
    case "ol":
      return [list(node)];
    case "table":
      return [table(node)];
    case "hr":
      return ["---"];
    case "blockquote": {
      const inside = blocks(children).join("\n\n");
      return inside ? [inside.split("\n").map((line) => (line ? `> ${line}` : ">")).join("\n")] : [];
    }
    case "pre": {
      const code = rawText(node).replace(/^\n|\n$/g, "");
      const fence = "`".repeat(Math.max(3, longestRun(code) + 1));
      return code.trim() ? [`${fence}\n${code}\n${fence}`] : [];
    }
    case "figcaption": {
      const text = oneLine(children, { em: true });
      return text ? [`*${text}*`] : [];
    }
    default:
      return blocks(children);
  }
}

/** A container's content: each block, and each run of loose text between blocks as a paragraph. */
function blocks(nodes: Node[]): string[] {
  const out: string[] = [];
  let run: Node[] = [];
  const flush = () => {
    const text = paragraph(run);
    if (text) out.push(text);
    run = [];
  };
  for (const node of nodes) {
    if (!isBlock(node)) {
      run.push(node);
      continue;
    }
    flush();
    out.push(...block(node).filter(Boolean));
  }
  flush();
  return out;
}

export function htmlToMarkdown(html: string): string {
  const root = load(sanitizeHtml(html), null, false).root()[0] as unknown as Node;
  return blocks(childrenOf(root)).join("\n\n");
}

/** Plain text (a title, an alternative text) on one line, escaped. */
export function markdownText(text: string): string {
  return escapeText(collapse(text).trim());
}

/** A picture on its own line; nothing for an address that is not http(s). */
export function markdownImage(url: string | null, alt: string | null): string {
  return url && /^https?:\/\//i.test(url) ? `![${markdownText(alt ?? "")}](${address(url)})` : "";
}
