import { isTopicWord } from "./topics";

/**
 * Backlink matching v2: the anchor text of a partner link.
 *
 * The anchor is always words ALREADY in the article (the place-link path,
 * lib/articles/link-guard.ts linkPhrase, links existing words and writes
 * nothing new). What varies is WHICH words, in four kinds:
 *
 *   branded  - the receiving website's brand or domain name ("Acme Dental").
 *   exact    - the target page's own keyword phrase ("teeth whitening").
 *   partial  - a short phrase around one of the target's keywords that is not
 *              the exact phrase ("safe teeth whitening at home").
 *   natural  - a short phrase about the topic without the target's keywords
 *              ("a gentle dental check-up").
 *
 * VARIETY (per target page, over ANCHOR_WINDOW_DAYS):
 *   - the same anchor text is never used twice for the same target page;
 *   - an exact-match anchor is used at most once (never repeated);
 *   - otherwise the kind used least often wins, ties in KIND_ORDER - exact
 *     last, since exact-match anchors are the ones search engines watch.
 *
 * Pure: no database, no HTML parsing (lib/backlinks/v2/placement.ts passes
 * the text nodes of one paragraph).
 */

export type AnchorKind = "branded" | "partial" | "exact" | "natural";
export type AnchorCandidate = { anchor: string; kind: AnchorKind; strength: number };
export type AnchorUse = { anchor: string; kind: AnchorKind | null; at: Date };

export const ANCHOR_WINDOW_DAYS = 90;
/** Preference when kinds are used equally often. */
export const KIND_ORDER: AnchorKind[] = ["natural", "partial", "branded", "exact"];
/** Words in a partial or natural anchor. */
const MIN_WORDS = 2;
const MAX_WORDS = 4;
const MAX_CHARS = 60;

export type AnchorTerms = {
  /** Brand names of the receiving website (brand_name, the domain's name). */
  brands: readonly string[];
  /** The target page's keyword phrases, most specific first. */
  exact: readonly string[];
  /** The target page's distinctive words. */
  keywords: ReadonlySet<string>;
  /** The receiving website's topic words (for natural anchors). */
  topicWords: ReadonlySet<string>;
};

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The first whole-word occurrence of `phrase` in `text` (any case, any spacing), as written there. */
export function findWords(text: string, phrase: string): string | null {
  const wanted = phrase.trim().replace(/\s+/g, " ");
  if (!wanted) return null;
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(wanted).replace(/ /g, "\\s+")}(?![\\p{L}\\p{N}])`, "iu");
  const match = pattern.exec(text);
  return match ? match[0] : null;
}

type Word = { text: string; lower: string; start: number; end: number };

function words(text: string): Word[] {
  const out: Word[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)) {
    const index = match.index ?? 0;
    out.push({ text: match[0], lower: match[0].toLowerCase(), start: index, end: index + match[0].length });
  }
  return out;
}

/** Runs of words with only spaces between them: a phrase never crosses punctuation. */
function clauses(text: string): Word[][] {
  const all = words(text);
  const runs: Word[][] = [];
  let run: Word[] = [];
  for (const word of all) {
    const previous = run[run.length - 1];
    if (previous && !/^\s+$/.test(text.slice(previous.end, word.start))) {
      runs.push(run);
      run = [];
    }
    run.push(word);
  }
  if (run.length) runs.push(run);
  return runs;
}

/** Word windows of MIN_WORDS..MAX_WORDS that start and end on a topic word (no "of the ..." anchors). */
function windows(text: string): { anchor: string; lowers: string[] }[] {
  const out: { anchor: string; lowers: string[] }[] = [];
  for (const run of clauses(text)) {
    for (let start = 0; start < run.length; start++) {
      if (!isTopicWord(run[start].lower)) continue;
      for (let size = MIN_WORDS; size <= MAX_WORDS && start + size <= run.length; size++) {
        const last = run[start + size - 1];
        if (!isTopicWord(last.lower)) continue;
        const anchor = text.slice(run[start].start, last.end);
        if (anchor.length > MAX_CHARS) break;
        out.push({ anchor, lowers: run.slice(start, start + size).map((w) => w.lower) });
      }
    }
  }
  return out;
}

const norm = (anchor: string) => anchor.trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Every anchor the paragraph's text offers, by kind; `strength` orders
 * candidates of one kind (more target keywords, then shorter).
 * `texts` are the paragraph's text nodes: an anchor never spans two of them,
 * as linkPhrase links within one text node.
 */
export function anchorCandidates(texts: readonly string[], terms: AnchorTerms): AnchorCandidate[] {
  const out: AnchorCandidate[] = [];
  const seen = new Set<string>();
  const push = (anchor: string, kind: AnchorKind, strength: number) => {
    const key = `${kind}:${norm(anchor)}`;
    if (seen.has(key) || anchor.trim().length < 2) return;
    seen.add(key);
    out.push({ anchor, kind, strength });
  };
  const exactSet = new Set(terms.exact.map(norm));

  for (const text of texts) {
    for (const brand of terms.brands) {
      const found = findWords(text, brand);
      if (found) push(found, "branded", 1);
    }
    for (const [i, phrase] of terms.exact.entries()) {
      const found = findWords(text, phrase);
      if (found) push(found, "exact", 1 - i * 0.01);
    }
    for (const window of windows(text)) {
      if (exactSet.has(norm(window.anchor))) continue;
      const hits = window.lowers.filter((word) => terms.keywords.has(word)).length;
      if (hits > 0) {
        push(window.anchor, "partial", hits / window.lowers.length + (window.lowers.length === 3 ? 0.05 : 0));
        continue;
      }
      const topical = window.lowers.filter((word) => terms.topicWords.has(word)).length;
      if (topical > 0) push(window.anchor, "natural", topical / window.lowers.length + (window.lowers.length === 3 ? 0.05 : 0));
    }
  }
  return out.sort((a, b) => b.strength - a.strength || a.anchor.length - b.anchor.length || a.anchor.localeCompare(b.anchor));
}

/** The anchors used for one target page within ANCHOR_WINDOW_DAYS. */
export function recentUses(history: readonly AnchorUse[], now: Date = new Date()): AnchorUse[] {
  const since = now.getTime() - ANCHOR_WINDOW_DAYS * 86_400_000;
  return history.filter((use) => use.at.getTime() >= since);
}

/** Whether this candidate is allowed for the target page, given its recent anchors. */
export function anchorAllowed(candidate: AnchorCandidate, recent: readonly AnchorUse[]): boolean {
  const text = norm(candidate.anchor);
  if (recent.some((use) => norm(use.anchor) === text)) return false;
  if (candidate.kind === "exact" && recent.some((use) => use.kind === "exact")) return false;
  return true;
}

/**
 * The anchor to use: allowed candidates only, the kind used least often over
 * the window first (ties in KIND_ORDER), the strongest candidate of it.
 */
export function chooseAnchor(candidates: readonly AnchorCandidate[], history: readonly AnchorUse[], now: Date = new Date()): AnchorCandidate | null {
  const recent = recentUses(history, now);
  const allowed = candidates.filter((candidate) => anchorAllowed(candidate, recent));
  if (allowed.length === 0) return null;
  const used = (kind: AnchorKind) => recent.filter((use) => use.kind === kind).length;
  const kinds = [...new Set(allowed.map((candidate) => candidate.kind))].sort(
    (a, b) => used(a) - used(b) || KIND_ORDER.indexOf(a) - KIND_ORDER.indexOf(b),
  );
  return allowed.find((candidate) => candidate.kind === kinds[0]) ?? null;
}

/** Brand names to look for: the brand as written, and the domain's name ("acme-dental.co.uk" -> "acme dental"). */
export function brandNames(brandName: string | null | undefined, domain: string | null | undefined): string[] {
  const out: string[] = [];
  if (brandName && brandName.trim().length >= 3) out.push(brandName.trim());
  const host = String(domain ?? "").toLowerCase().replace(/^www\./, "");
  const label = host.split(".")[0] ?? "";
  if (label.length >= 3) {
    const spaced = label.replace(/[-_]+/g, " ").trim();
    if (!out.some((name) => norm(name) === spaced)) out.push(spaced);
  }
  return out;
}
