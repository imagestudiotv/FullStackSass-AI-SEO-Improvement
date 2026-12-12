/**
 * Backlink matching v2: a website's fine-grained topics, without an AI call.
 *
 * The coarse NICHE_GROUPS of lib/backlinks/matching.ts put a wedding
 * photographer and a hotel in the same "hospitality" bucket as every
 * restaurant. v2 reads what the website itself is about: the words of its
 * page titles, H1s and headings, as the crawler stored them (pages table).
 *
 *   1. Every title / H1 / heading is cut into words (any script), common
 *      words of the six app languages dropped (STOP).
 *   2. Each word, and each pair of adjacent words ("wedding photography"),
 *      scores its field weight: title 3, H1 2, heading 1 - a title says what
 *      a page is about more than a sub-heading does. A pair scores 1.5 times,
 *      being more specific.
 *   3. A term found on only one page counts half (a one-off), and on a site
 *      of five or more pages a term in more than 60% of the TITLES is
 *      boilerplate - the brand or a "| City" suffix - and is dropped.
 *   4. The best TOPIC_LIMIT terms are kept, weights scaled to sum to 1.
 *
 * Pure: no database, no network. Deterministic for the same pages.
 */

export type Topic = { term: string; weight: number };

export type TopicPage = {
  title: string | null;
  h1: string | null;
  /** The page's headings as the crawler stored them (strings, or { text }). */
  headings: unknown;
};

/** Topics kept per website. */
export const TOPIC_LIMIT = 12;

const FIELD_WEIGHT = { title: 3, h1: 2, heading: 1 } as const;
const PAIR_BONUS = 1.5;
/** A title word on more than this share of a site's titles is boilerplate (brand, city suffix). */
const BOILERPLATE_SHARE = 0.6;
const BOILERPLATE_MIN_PAGES = 5;

/**
 * Words that say nothing about a topic, in the six app languages. Short on
 * purpose: words of three letters or fewer are dropped anyway.
 */
const STOP = new Set([
  // English
  "about", "after", "also", "best", "can", "does", "each", "from", "have", "here", "home", "how", "into", "more", "most",
  "need", "news", "page", "read", "should", "some", "than", "that", "their", "them", "then", "there", "these", "they",
  "this", "those", "what", "when", "where", "which", "while", "who", "why", "will", "with", "your", "yours", "ours",
  "guide", "tips", "blog", "contact", "welcome", "services", "service", "company", "online", "learn", "everything",
  "know", "things", "ways", "make", "using", "used", "like", "just", "only", "very", "really", "every", "other",
  // Spanish
  "para", "como", "cómo", "este", "esta", "estos", "estas", "sobre", "todo", "todos", "nuestro", "nuestra", "nuestros",
  "desde", "hasta", "entre", "cuando", "donde", "dónde", "qué", "porque", "más", "pero", "inicio", "contacto",
  // French
  "pour", "avec", "dans", "sans", "sont", "votre", "vos", "notre", "nos", "plus", "tout", "tous", "toutes", "comment",
  "quoi", "quand", "accueil", "chez", "leur", "leurs", "être", "cette", "ceux",
  // Italian
  "per", "come", "della", "delle", "degli", "dello", "nella", "nelle", "questo", "questa", "sono", "tutto", "tutti",
  "nostro", "nostra", "nostri", "vostro", "anche", "dove", "quando", "perché", "più", "contatti", "chi",
  // German
  "und", "oder", "aber", "für", "mit", "von", "dem", "den", "der", "die", "das", "ein", "eine", "einen", "einem",
  "einer", "ihre", "ihr", "unsere", "unser", "wie", "was", "wann", "warum", "über", "mehr", "alle", "auch", "nicht",
  "kontakt", "startseite",
  // Romanian
  "pentru", "care", "este", "sunt", "acest", "această", "aceste", "despre", "noastre", "nostru", "voastre", "cum",
  "când", "unde", "mai", "toate", "toți", "acasă", "contact",
]);

/** The words of a text that can carry a topic: lowercased, any script, longer than 3 letters, not STOP or digits. */
export function topicWords(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => [...word].length > 3 && !STOP.has(word) && !/^\p{N}+$/u.test(word));
}

/** Whether a word is a topic word (used by the anchor chooser for phrase edges). */
export function isTopicWord(word: string): boolean {
  const lower = word.toLowerCase();
  return [...lower].length > 3 && !STOP.has(lower) && !/^\p{N}+$/u.test(lower);
}

/** Headings as the crawler stores them: an array of strings, or of { text } / { level, text } objects. */
export function headingTexts(headings: unknown): string[] {
  if (!Array.isArray(headings)) return [];
  const out: string[] = [];
  for (const heading of headings) {
    if (typeof heading === "string") out.push(heading);
    else if (heading && typeof heading === "object" && typeof (heading as { text?: unknown }).text === "string") {
      out.push((heading as { text: string }).text);
    }
  }
  return out;
}

/** Single words and adjacent pairs of one text segment. */
function terms(text: string | null | undefined): { term: string; pair: boolean }[] {
  // Pairs only within one segment: " | " or ":" between words ends the phrase.
  const out: { term: string; pair: boolean }[] = [];
  for (const segment of String(text ?? "").split(/[|:–—·•,;()]/u)) {
    const words = topicWords(segment);
    for (let i = 0; i < words.length; i++) {
      out.push({ term: words[i], pair: false });
      if (i + 1 < words.length && words[i] !== words[i + 1]) out.push({ term: `${words[i]} ${words[i + 1]}`, pair: true });
    }
  }
  return out;
}

/** A website's topics from its pages (see the file comment for the method). */
export function extractTopics(pages: readonly TopicPage[], limit = TOPIC_LIMIT): Topic[] {
  const score = new Map<string, number>();
  const pagesWith = new Map<string, number>();
  const titlesWith = new Map<string, number>();
  let titled = 0;

  for (const page of pages) {
    const seen = new Set<string>();
    const add = (text: string | null | undefined, weight: number) => {
      for (const { term, pair } of terms(text)) {
        score.set(term, (score.get(term) ?? 0) + weight * (pair ? PAIR_BONUS : 1));
        seen.add(term);
      }
    };
    add(page.title, FIELD_WEIGHT.title);
    add(page.h1, FIELD_WEIGHT.h1);
    for (const heading of headingTexts(page.headings)) add(heading, FIELD_WEIGHT.heading);
    for (const term of seen) pagesWith.set(term, (pagesWith.get(term) ?? 0) + 1);
    if (page.title) {
      titled += 1;
      for (const term of new Set(terms(page.title).map((t) => t.term))) titlesWith.set(term, (titlesWith.get(term) ?? 0) + 1);
    }
  }

  const ranked: Topic[] = [];
  for (const [term, raw] of score) {
    if (titled >= BOILERPLATE_MIN_PAGES && (titlesWith.get(term) ?? 0) / titled > BOILERPLATE_SHARE) continue;
    const once = (pagesWith.get(term) ?? 0) < 2 && pages.length > 1;
    ranked.push({ term, weight: once ? raw / 2 : raw });
  }
  // Highest first; ties alphabetically, so the same pages always give the same topics.
  ranked.sort((a, b) => b.weight - a.weight || a.term.localeCompare(b.term));
  const kept = ranked.slice(0, limit);
  const total = kept.reduce((sum, topic) => sum + topic.weight, 0);
  if (total <= 0) return [];
  return kept.map((topic) => ({ term: topic.term, weight: Math.round((topic.weight / total) * 10_000) / 10_000 }));
}

/** Topic weights with each pair's words added at half its weight, so "wedding photography" meets "photography". */
function expanded(topics: readonly Topic[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const { term, weight } of topics) {
    out.set(term, (out.get(term) ?? 0) + weight);
    const words = term.split(" ");
    if (words.length > 1) for (const word of words) out.set(word, (out.get(word) ?? 0) + weight / 2);
  }
  return out;
}

/** Cosine similarity of two topic lists (0 when either is empty), 0-1. */
export function topicOverlap(a: readonly Topic[], b: readonly Topic[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const left = expanded(a);
  const right = expanded(b);
  let dot = 0;
  for (const [term, weight] of left) dot += weight * (right.get(term) ?? 0);
  const norm = (map: Map<string, number>) => Math.sqrt([...map.values()].reduce((sum, w) => sum + w * w, 0));
  const denominator = norm(left) * norm(right);
  return denominator > 0 ? Math.min(1, dot / denominator) : 0;
}

/**
 * The topic terms both lists share, strongest first (for "why it fits"); a
 * word already inside a listed pair is not listed again.
 */
export function sharedTopics(a: readonly Topic[], b: readonly Topic[], limit = 3): string[] {
  const right = expanded(b);
  const out: string[] = [];
  const sorted = [...a].filter((topic) => right.has(topic.term)).sort((x, y) => y.weight - x.weight || x.term.localeCompare(y.term));
  // Pairs first, so their own words are recognised as covered whatever their weights.
  for (const topic of [...sorted.filter((t) => t.term.includes(" ")), ...sorted.filter((t) => !t.term.includes(" "))]) {
    if (out.length >= limit) break;
    const covered = !topic.term.includes(" ") && out.some((term) => term.split(" ").includes(topic.term));
    if (!covered) out.push(topic.term);
  }
  return out;
}

/** The element-wise average of equal-length vectors; null when there are none. */
export function averageEmbedding(vectors: readonly (readonly number[])[]): number[] | null {
  const usable = vectors.filter((vector) => Array.isArray(vector) && vector.length > 0);
  if (usable.length === 0) return null;
  const size = usable[0].length;
  const sum = new Array<number>(size).fill(0);
  let count = 0;
  for (const vector of usable) {
    if (vector.length !== size) continue;
    for (let i = 0; i < size; i++) sum[i] += vector[i];
    count += 1;
  }
  return count ? sum.map((value) => value / count) : null;
}

/** Cosine similarity of two vectors (-1..1), or null when either is missing or they differ in size. */
export function cosine(a: readonly number[] | null | undefined, b: readonly number[] | null | undefined): number | null {
  if (!a || !b || a.length === 0 || a.length !== b.length) return null;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : null;
}

/** A pgvector value as read back: number[] from drizzle, or "[0.1,0.2]" text (PGlite stores the column as text). */
export function readVector(value: unknown): number[] | null {
  if (Array.isArray(value)) return value.map(Number);
  if (typeof value === "string" && value.startsWith("[")) {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed.map(Number) : null;
    } catch {
      return null;
    }
  }
  return null;
}
