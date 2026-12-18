import { load } from "cheerio";
import { dataBlock } from "@/lib/ai/untrusted";
import { comparableLinkUrl } from "@/lib/backlinks/follow";
import type { ArticleBrief } from "./generate";
import { readHref, siteScope, type SiteScope } from "./link-guard";

/**
 * "Lower-cost articles" (lib/articles/lower-cost.ts): the evidence correction
 * as a list of edits instead of the whole article written again. The model
 * (evidenceEditsRoute in lib/ai/article-tasks.ts) gets the correction's own
 * instructions and material, with the answer asked for here; the edits are
 * applied in code, one by one. An edit that does not apply cleanly is left
 * out and asked for once more (editsRetrySystem); when that fails too, the
 * caller (evidence-correction.ts) corrects the article in full.
 */

export type TextEdit = { find: string; replace: string };

/** An edit that was not applied, and why. `index` counts from 0 in its answer. */
export type FailedEdit = { index: number; edit: TextEdit; problem: string };

/**
 * Which links an edit may remove. `ownHosts`: the business's own website
 * (lowercase, with its www twin); null when the brief does not say, and then
 * every link stays, as before. `keep`: other addresses that must stay as they
 * are, such as the partner link the writer was asked to carry.
 */
export type LinkRules = { ownHosts: ReadonlySet<string> | null; keep?: readonly string[] };

const KEEP_EVERY_LINK: LinkRules = { ownHosts: null };

/**
 * The links of this brief: its own website is the safer writer's hosts
 * (seller-context.ts) and the hosts of the pages the writer was given;
 * the required link (brief.backlink) is written into the draft by the writer.
 */
export function linkRulesFor(brief: Pick<ArticleBrief, "seller" | "sitePages" | "backlink">): LinkRules {
  const hosts = new Set<string>();
  const add = (url: string) => {
    try {
      for (const host of siteScope({ url }).hosts) hosts.add(host);
    } catch {
      // Not an address: nothing to add.
    }
  };
  for (const host of brief.seller?.ownHosts ?? []) add(`https://${host}`);
  for (const page of brief.sitePages ?? []) add(page.url);
  return { ownHosts: hosts.size ? hosts : null, keep: brief.backlink?.url ? [brief.backlink.url] : [] };
}

/** Each correction's answer sentence, in both prompts: the one the edits replace. */
export const FULL_ANSWER = `Return the COMPLETE article as JSON {"bodyHtml":"HTML fragment"}.`;

function linkRule(rules: LinkRules): string {
  if (!rules.ownHosts?.size) return "Keep every link of the draft: you may correct its words, but never remove one or change its address.";
  const hosts = [...rules.ownHosts].slice(0, 6).join(", ");
  return `A link to the business's own website (a relative address, or one on ${hosts}) and the link the article is required to carry always stay, with the same address: you may correct their words only. A link to any other website may be removed together with its sentence, or unwrapped into its plain words, when a finding requires it, but its address is never changed to another one.`;
}

const editsAnswer = (rules: LinkRules) => `Do not return the article. Return only the edits that make these corrections, as JSON {"edits":[{"find":"...","replace":"..."}],"rewriteNeeded":false}.
Each "find" is copied character for character from the draft's HTML: the same spaces, quotation marks, entities (such as &amp;) and tags. Keep it short: one sentence or less, inside one paragraph, list item or table cell, with a tag only when the edit changes that tag, yet long enough to occur only once in the draft. "replace" is the corrected HTML that takes its place, or "" to remove it. Make one edit for each place that changes. The edits are applied in order, each to the text as the earlier ones left it, so they never overlap.
Keep every heading, table and picture of the draft: you may correct their words, but never remove one. ${linkRule(rules)} This comes before any instruction below to remove such a part: when a finding can only be corrected by removing a heading, table or picture, a link that must stay, or by rewriting most of the article, return no edits and "rewriteNeeded": true.`;

/** The correction's instructions, asking for edits instead of the article. */
export function editsSystem(system: string, rules: LinkRules = KEEP_EVERY_LINK): string {
  if (!system.includes(FULL_ANSWER)) throw new Error("The correction's instructions no longer ask for the article in the known words");
  return system.replace(FULL_ANSWER, () => editsAnswer(rules));
}

const RETRY_RULE = `This is the second and last request for these edits. The draft in the material already has every edit of your first answer that could be applied. The failedEdits list holds the ones that could not be applied, each with its problem. Return edits only for the points those failed edits were meant to correct, made again so that they apply to the draft as it is now: copy each "find" from this draft exactly, keep it short and occurring only once, and keep the links, headings, tables and pictures the rules above keep. Do not repeat or undo the edits already applied. When a point can only be corrected by rewriting the article, return no edits and "rewriteNeeded": true.`;

/** The second request's instructions: the first one's, then what is asked again. */
export function editsRetrySystem(system: string, rules: LinkRules = KEEP_EVERY_LINK): string {
  return `${editsSystem(system, rules)}\n${RETRY_RULE}`;
}

/** The edits of the first answer that could not be applied, for the second request's material. */
export function failedEditsBlock(failed: readonly FailedEdit[]): string {
  return dataBlock("website_page", JSON.stringify({
    failedEdits: failed.map(({ edit, problem }) => ({ find: edit.find, replace: edit.replace, problem })),
  }));
}

export const EDITS_SCHEMA = {
  type: "object",
  properties: {
    edits: {
      type: "array",
      items: { type: "object", properties: { find: { type: "string" }, replace: { type: "string" } }, required: ["find", "replace"], additionalProperties: false },
    },
    rewriteNeeded: { type: "boolean" },
  },
  required: ["edits", "rewriteNeeded"],
  additionalProperties: false,
} as const;

/** The model's answer, or why it cannot be used. No edits is not a correction: the findings stand, so the full one is made. */
export function parseEdits(text: string): { edits: TextEdit[] } | { problem: string } {
  let raw: { edits?: unknown; rewriteNeeded?: unknown };
  try {
    raw = JSON.parse(text) as typeof raw;
  } catch {
    return { problem: "The edits were not valid JSON" };
  }
  if (raw.rewriteNeeded === true) return { problem: "The model asked for a full rewrite" };
  if (!Array.isArray(raw.edits)) return { problem: "The answer held no edits" };
  const edits = raw.edits.filter((edit): edit is TextEdit => typeof edit?.find === "string" && typeof edit?.replace === "string");
  if (edits.length !== raw.edits.length) return { problem: "An edit was malformed" };
  if (!edits.length) return { problem: "The answer held no edits" };
  return { edits };
}

/* ---------------- finding an edit's place: exactly, or with small differences of form */

/** Tags and comments, as the draft's HTML writes them. */
const TAG = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^<>]*>/g;
const ENTITY = /&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});/iy;
const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", shy: "",
  lsquo: "'", rsquo: "'", sbquo: "'", ldquo: "\"", rdquo: "\"", bdquo: "\"", prime: "'", Prime: "\"",
  ndash: "-", mdash: "-", minus: "-", hellip: "...", laquo: "«", raquo: "»", euro: "€", copy: "©", reg: "®",
  trade: "™", times: "×", middot: "·", bull: "•", deg: "°",
};

function decodeEntity(body: string): string | null {
  if (body[0] === "#") {
    const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : null;
  }
  return NAMED[body] ?? NAMED[body.toLowerCase()] ?? null;
}

/** One character of text in its plain form: any space a space, typographic quotation marks and dashes straight. */
function foldChar(char: string): string {
  if (/\s/.test(char)) return " ";
  if (/[\u00ad\u200b-\u200d\u2060\ufeff]/.test(char)) return "";
  if (/[\u2018\u2019\u201a\u201b\u2032]/.test(char)) return "'";
  if (/[\u201c\u201d\u201e\u201f\u2033]/.test(char)) return "\"";
  if (/[\u2010-\u2015\u2212]/.test(char)) return "-";
  if (char === "\u2026") return "...";
  return char;
}

/** A tag in one form: lowercase names, values in double quotes with their entities read, no self-closing slash. */
function foldTag(tag: string): string {
  if (tag.startsWith("<!--")) return tag;
  const closing = /^<\/\s*([a-zA-Z][\w:-]*)/.exec(tag);
  if (closing) return `</${closing[1]!.toLowerCase()}>`;
  const open = /^<([a-zA-Z][\w:-]*)([\s\S]*?)\/?>$/.exec(tag);
  if (!open) return tag;
  const attributes: string[] = [];
  for (const match of open[2]!.matchAll(/([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    const value = match[2] ?? match[3] ?? match[4];
    const read = value === undefined ? undefined : value.replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});/gi, (whole, body: string) => decodeEntity(body) ?? whole);
    attributes.push(read === undefined ? match[1]!.toLowerCase() : `${match[1]!.toLowerCase()}="${read}"`);
  }
  return `<${[open[1]!.toLowerCase(), ...attributes].join(" ")}>`;
}

/**
 * The HTML in a plain form for finding an edit's place, with the span of the
 * original each plain character came from. A tag, an entity and a run of
 * spaces are each one unit; spaces next to a tag are left out.
 */
type Folded = { text: string; starts: number[]; ends: number[] };

function fold(html: string): Folded {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  const emit = (chars: string, start: number, end: number) => {
    for (let i = 0; i < chars.length; i++) {
      text += chars[i];
      starts.push(start);
      ends.push(end);
    }
  };
  const foldText = (from: number, to: number) => {
    const first = text.length;
    let at = from;
    while (at < to) {
      ENTITY.lastIndex = at;
      const entity = html[at] === "&" ? ENTITY.exec(html) : null;
      const decoded = entity && entity.index + entity[0].length <= to ? decodeEntity(entity[1]!) : null;
      const length = decoded !== null ? entity![0].length : 1;
      const plain = [...(decoded ?? html[at]!)].map(foldChar).join("");
      if (plain === " " && text.length > first && text[text.length - 1] === " ") ends[ends.length - 1] = at + length;
      else emit(plain, at, at + length);
      at += length;
    }
    // A space at either end of a text touches a tag, or the edge: left out, on both sides alike.
    if (text.length > first && text[text.length - 1] === " ") {
      text = text.slice(0, -1);
      starts.pop();
      ends.pop();
    }
    if (text.length > first && text[first] === " ") {
      text = text.slice(0, first) + text.slice(first + 1);
      starts.splice(first, 1);
      ends.splice(first, 1);
    }
  };
  let last = 0;
  for (const match of html.matchAll(TAG)) {
    foldText(last, match.index);
    emit(foldTag(match[0]), match.index, match.index + match[0].length);
    last = match.index + match[0].length;
  }
  foldText(last, html.length);
  return { text, starts, ends };
}

/** Where `find` stands in `html`: exactly once as written, or else exactly once in the plain form, on whole tags. */
function locate(html: string, find: string): { start: number; end: number } | { problem: string } {
  if (!find) return { problem: "was empty" };
  const at = html.indexOf(find);
  if (at >= 0) {
    if (html.indexOf(find, at + 1) >= 0) return { problem: "occurs more than once in the draft" };
    return { start: at, end: at + find.length };
  }
  const draft = fold(html);
  const needle = fold(find).text;
  const start = needle ? draft.text.indexOf(needle) : -1;
  if (start < 0) return { problem: "was not found in the draft" };
  if (draft.text.indexOf(needle, start + 1) >= 0) return { problem: "occurs more than once in the draft" };
  const end = start + needle.length;
  // Inside a unit (a tag, mostly): the place would cut it.
  if ((start > 0 && draft.starts[start] === draft.starts[start - 1]) || (end < draft.text.length && draft.ends[end] === draft.ends[end - 1])) {
    return { problem: "begins or ends inside a tag of the draft" };
  }
  return { start: draft.starts[start]!, end: draft.ends[end - 1]! };
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

/** Every tag closed, in order. */
function wellFormed(html: string): boolean {
  const open: string[] = [];
  for (const [tag] of html.matchAll(TAG)) {
    if (tag.startsWith("<!--")) continue;
    const name = /^<\/?\s*([a-zA-Z][\w:-]*)/.exec(tag)![1]!.toLowerCase();
    if (tag[1] === "/") {
      if (open.pop() !== name) return false;
    } else if (!VOID_TAGS.has(name) && !tag.endsWith("/>")) {
      open.push(name);
    }
  }
  return open.length === 0;
}

/**
 * The edits applied in order, each to the text as the earlier ones left it.
 * Each "find" must stand exactly once in that text (as written, or with only
 * spaces, entities, quotation marks, dashes or the tags' form differing), and
 * the edit must leave the HTML well-formed and keep the article's structure
 * (structureLost). One that does not is left out, with its problem; the others
 * are applied.
 */
export function applyEdits(html: string, edits: TextEdit[], rules: LinkRules = KEEP_EVERY_LINK): { html: string; failed: FailedEdit[] } {
  let text = html;
  const failed: FailedEdit[] = [];
  for (const [index, edit] of edits.entries()) {
    const label = `Edit ${index + 1} of ${edits.length}`;
    const place = locate(text, edit.find);
    if ("problem" in place) {
      failed.push({ index, edit, problem: `${label} ${place.problem}` });
      continue;
    }
    const next = text.slice(0, place.start) + edit.replace + text.slice(place.end);
    const problem = wellFormed(text) && !wellFormed(next) ? "would leave a tag unclosed" : structureLost(text, next, rules);
    if (problem) {
      failed.push({ index, edit, problem: `${label} ${problem}` });
      continue;
    }
    text = next;
  }
  return { html: text, failed };
}

/* ---------------- what an edit must keep */

/** An address that must stay: the business's own website, the required link, or anything that is not plainly another website. */
function mustStay(href: string, rules: LinkRules): boolean {
  if (!rules.ownHosts?.size) return true;
  if (rules.keep?.some((url) => comparableLinkUrl(url) === comparableLinkUrl(href))) return true;
  const hosts = [...rules.ownHosts];
  const scope: SiteScope = { origin: `https://${hosts[0]}`, hosts: rules.ownHosts };
  return readHref(href, scope).kind !== "external";
}

/**
 * Why the edited text is not the draft's article any more, or null: every
 * heading, table and picture the draft had must still be there, and every
 * link that must stay (mustStay) with the same address. A link to another
 * website may go, but not become a link to another outside address. Their
 * words may change.
 */
export function structureLost(before: string, after: string, rules: LinkRules = KEEP_EVERY_LINK): string | null {
  const read = (html: string) => {
    const $ = load(html, null, false);
    return {
      h2: $("h2").length,
      h3: $("h3").length,
      tables: $("table").length,
      links: $("a[href]").toArray().map((node) => node.attribs.href ?? ""),
      pictures: $("img[src]").toArray().map((node) => node.attribs.src ?? ""),
    };
  };
  const was = read(before);
  const now = read(after);
  if (now.h2 < was.h2 || now.h3 < was.h3) return "removed a heading";
  if (now.tables < was.tables) return "removed a table";
  /** What `old` has that `kept` does not, counting repeats. */
  const missing = (old: string[], kept: string[]) => {
    const left = [...kept];
    return old.filter((item) => {
      const at = left.indexOf(item);
      if (at < 0) return true;
      left.splice(at, 1);
      return false;
    });
  };
  const lost = missing(was.links, now.links);
  if (lost.some((href) => mustStay(href, rules))) {
    return rules.ownHosts?.size ? "removed or changed a link to the business's own website or a required link" : "removed or changed a link";
  }
  if (lost.length && missing(now.links, was.links).some((href) => !mustStay(href, rules))) return "changed the address of a link to another website";
  if (missing(was.pictures, now.pictures).length) return "removed a picture";
  return null;
}
