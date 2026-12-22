/**
 * @mentions of businesses in post and comment text (Daniel, 22 Dec 2026: "mention other businesses inside the
 * RepGet Network by typing @business name, it searches once you start writing, same as Facebook"). Pure and
 * browser-safe.
 *
 * Stored in the text as a token, `@[Business name](<profile id>)`: the id makes the link survive a rename or a new
 * handle (it opens /network/m/<id>, which finds the profile's current address), the name is what readers see. The
 * server rewrites every token before saving (mentions.ts cleanMentions): the name becomes the profile's real one, and
 * a token for an unknown, hidden or removed profile, or past MENTIONS_MAX, becomes plain "@name" text. So a token
 * typed by hand can never show one business's name over another's link.
 *
 * In a text box the member sees "@Business name"; the chosen mentions are kept beside the text ({ id, name }) and
 * turned into tokens when the post is sent (encodeMentions), and back when one is edited (decodeMentions).
 */

/** Mentions one post or comment may hold (the brief: "e.g. 10"). */
export const MENTIONS_MAX = 10;
/** A name in a token is at most this long; longer names are cut. */
export const MENTION_NAME_MAX = 80;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** Group 1: the name, group 2: the profile id. */
export const MENTION_TOKEN = new RegExp(`@\\[([^\\[\\]\\n]{1,${MENTION_NAME_MAX}})\\]\\((${UUID})\\)`, "gi");

export type MentionRef = { id: string; name: string };
export type MentionPiece = { kind: "text"; text: string } | { kind: "mention"; id: string; name: string };

/** A name as a token may hold it: no brackets, no line break, trimmed, cut. */
export function cleanMentionName(name: string): string {
  return String(name ?? "")
    .replace(/[[\]\n\r]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MENTION_NAME_MAX)
    .trim();
}

export function mentionToken(ref: MentionRef): string {
  return `@[${cleanMentionName(ref.name)}](${ref.id.toLowerCase()})`;
}

/** The text cut into plain pieces and mentions, in order. */
export function mentionPieces(text: string): MentionPiece[] {
  const source = String(text ?? "");
  const out: MentionPiece[] = [];
  let at = 0;
  for (const match of source.matchAll(MENTION_TOKEN)) {
    const start = match.index ?? 0;
    if (start > at) out.push({ kind: "text", text: source.slice(at, start) });
    out.push({ kind: "mention", name: match[1], id: match[2].toLowerCase() });
    at = start + match[0].length;
  }
  if (at < source.length) out.push({ kind: "text", text: source.slice(at) });
  return out;
}

/** Where each token sits in the text (end exclusive), so "See more" never cuts one in two. */
export function mentionRanges(text: string): { start: number; end: number }[] {
  return [...String(text ?? "").matchAll(MENTION_TOKEN)].map((match) => ({ start: match.index ?? 0, end: (match.index ?? 0) + match[0].length }));
}

/** The profile ids mentioned, each once, in order. */
export function mentionIds(text: string): string[] {
  return [...new Set(mentionPieces(text).flatMap((piece) => (piece.kind === "mention" ? [piece.id] : [])))];
}

/** The text as people read it, "@Business name" (search rows, page descriptions, the AI's prompt, notifications). */
export function mentionsToPlain(text: string): string {
  return String(text ?? "").replace(MENTION_TOKEN, (_all, name: string) => `@${name}`);
}

/** Keeps the tokens whose profile `keep` gives a name for (its current one), up to `max` different profiles; the others become "@name". */
export function rewriteMentions(text: string, keep: (id: string) => string | null, max: number = MENTIONS_MAX): string {
  const kept = new Set<string>();
  return mentionPieces(text)
    .map((piece) => {
      if (piece.kind === "text") return piece.text;
      const name = keep(piece.id);
      if (name && (kept.has(piece.id) || kept.size < max)) {
        kept.add(piece.id);
        return mentionToken({ id: piece.id, name });
      }
      return `@${piece.name}`;
    })
    .join("");
}

const BOUNDARY = /[\p{L}\p{N}_]/u;

/**
 * The text a member typed ("Thanks @Image Studio!") with the mentions they chose turned into tokens: each
 * "@name" of a chosen mention that still stands whole in the text (not followed by a letter or digit). Longer
 * names first, so "@Image Studio Pro" is not taken for "@Image Studio".
 */
export function encodeMentions(text: string, chosen: readonly MentionRef[]): string {
  let out = String(text ?? "");
  const refs = [...new Map(chosen.map((ref) => [ref.id.toLowerCase(), { id: ref.id.toLowerCase(), name: cleanMentionName(ref.name) }])).values()].filter((ref) => ref.name);
  refs.sort((a, b) => b.name.length - a.name.length);
  for (const ref of refs) {
    const written = `@${ref.name}`;
    let from = 0;
    let result = "";
    for (;;) {
      const index = out.indexOf(written, from);
      if (index < 0) break;
      const after = out[index + written.length];
      // Inside a token already placed ("@[..." never matches "@name"), or part of a longer word: left as written.
      if (after !== undefined && BOUNDARY.test(after)) {
        result += out.slice(from, index + written.length);
        from = index + written.length;
        continue;
      }
      result += out.slice(from, index) + mentionToken(ref);
      from = index + written.length;
    }
    out = result + out.slice(from);
  }
  return out;
}

/** A stored text back as the text box shows it, with the mentions it holds. */
export function decodeMentions(text: string): { text: string; mentions: MentionRef[] } {
  const mentions = new Map<string, MentionRef>();
  for (const piece of mentionPieces(text)) if (piece.kind === "mention" && !mentions.has(piece.id)) mentions.set(piece.id, { id: piece.id, name: piece.name });
  return { text: mentionsToPlain(text), mentions: [...mentions.values()] };
}

/** Characters a name being typed after "@" may hold (letters, digits, spaces and the usual signs of business names). */
const QUERY = /^[\p{L}\p{N}][\p{L}\p{N} .&'’_-]{0,39}$/u;

/**
 * The "@name" being typed just before the caret, for the suggestions: where its "@" is and what follows it.
 * The "@" starts the text or follows a space, a line break or an opening sign; up to 40 characters, at most 3
 * words, no line break. Null when the caret is not in one.
 */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = String(text ?? "").slice(0, Math.max(0, caret));
  const at = before.lastIndexOf("@");
  if (at < 0) return null;
  const previous = at > 0 ? before[at - 1] : "";
  if (previous && !/[\s([{"'“‘]/.test(previous)) return null;
  const query = before.slice(at + 1);
  if (!QUERY.test(query) || query.split(" ").length > 3 || /\s{2}/.test(query)) return null;
  return { start: at, query };
}

/** The text with the typed "@query" (from `start` to the caret) replaced by "@Name ", and where the caret goes. */
export function insertMention(text: string, start: number, caret: number, name: string): { text: string; caret: number } {
  const written = `@${cleanMentionName(name)} `;
  const rest = text.slice(caret).replace(/^ /, "");
  return { text: `${text.slice(0, start)}${written}${rest}`, caret: start + written.length };
}

/** The chosen mentions that still appear in the text ("@name" whole), so a removed one is not sent. */
export function mentionsInText(text: string, chosen: readonly MentionRef[]): MentionRef[] {
  const seen = new Set<string>();
  return chosen.filter((ref) => {
    const key = ref.id.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return encodeMentions(text, [ref]) !== text;
  });
}
