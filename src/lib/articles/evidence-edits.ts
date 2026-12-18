import { load } from "cheerio";

/**
 * "Lower-cost articles" (lib/articles/lower-cost.ts): the evidence correction
 * as a list of edits instead of the whole article written again. The model
 * (evidenceEditsRoute in lib/ai/article-tasks.ts) gets the correction's own
 * instructions and material, with the answer asked for here; the edits are
 * applied in code. Anything that does not apply cleanly is refused, and the
 * caller (evidence-correction.ts) then corrects the article in full.
 */

export type TextEdit = { find: string; replace: string };

/** Each correction's answer sentence, in both prompts: the one the edits replace. */
export const FULL_ANSWER = `Return the COMPLETE article as JSON {"bodyHtml":"HTML fragment"}.`;

const EDITS_ANSWER = `Do not return the article. Return only the edits that make these corrections, as JSON {"edits":[{"find":"...","replace":"..."}],"rewriteNeeded":false}.
Each "find" is copied character for character from the draft's HTML, tags included, and is long enough to occur only once in it. "replace" is the corrected HTML that takes its place, or "" to remove it. The edits are applied in order, each to the text as the earlier ones left it, so they never overlap.
Keep every heading, link, table and picture of the draft: you may correct their words, but never remove one or change a link's address. This comes before any instruction below to remove such a part: when a finding can only be corrected by removing a heading, link, table or picture, or by rewriting most of the article, return no edits and "rewriteNeeded": true.`;

/** The correction's instructions, asking for edits instead of the article. */
export function editsSystem(system: string): string {
  if (!system.includes(FULL_ANSWER)) throw new Error("The correction's instructions no longer ask for the article in the known words");
  return system.replace(FULL_ANSWER, () => EDITS_ANSWER);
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

/** The edits applied in order. Each "find" must occur exactly once in the text as the earlier edits left it. */
export function applyEdits(html: string, edits: TextEdit[]): { html: string } | { problem: string } {
  let text = html;
  for (const [index, edit] of edits.entries()) {
    const at = edit.find ? text.indexOf(edit.find) : -1;
    if (at < 0) return { problem: `Edit ${index + 1} of ${edits.length} was not found in the draft` };
    if (text.indexOf(edit.find, at + 1) >= 0) return { problem: `Edit ${index + 1} of ${edits.length} occurs more than once in the draft` };
    text = text.slice(0, at) + edit.replace + text.slice(at + edit.find.length);
  }
  return { html: text };
}

/**
 * Why the edited text is not the draft's article any more, or null: every
 * heading, table, link (by address) and picture the draft had must still be
 * there. Their words may change.
 */
export function structureLost(before: string, after: string): string | null {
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
  if (now.h2 < was.h2 || now.h3 < was.h3) return "The edits removed a heading";
  if (now.tables < was.tables) return "The edits removed a table";
  const missing = (old: string[], kept: string[]) => {
    const left = [...kept];
    return old.some((item) => {
      const at = left.indexOf(item);
      if (at < 0) return true;
      left.splice(at, 1);
      return false;
    });
  };
  if (missing(was.links, now.links)) return "The edits removed or changed a link";
  if (missing(was.pictures, now.pictures)) return "The edits removed a picture";
  return null;
}
