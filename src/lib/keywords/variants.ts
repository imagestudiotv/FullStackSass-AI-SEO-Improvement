/**
 * One keyword per search, not one per spelling.
 *
 * Research returns the same search in several forms - an inflection ("для
 * мужчині" / "для мужчини"), a typo, a plural, the words in another order
 * ("dentist dublin" / "dublin dentist") - and each became its own keyword row,
 * its own slot in the plan and, eventually, two articles competing for one
 * query (review of 2026-11-27, a Ukrainian site). Here they are grouped and
 * only the form people search most is kept.
 *
 * Deterministic and free: no model call. Deliberately conservative - two
 * keywords merge only when every word of one pairs with a word of the other:
 *  - the same word, or
 *  - the same word with a different ending (a shared start of all but the
 *    last two letters, five letters at least: "мужчині" / "мужчини"), or
 *  - a plural made with s/es/ies ("shoe" / "shoes", "agency" / "agencies"), or
 *  - one typing slip in a longer word that starts the same ("привітання" /
 *    "привітаня"), never in its first three letters, so "hotels" and "motels"
 *    stay apart.
 * An ending that makes another word is not an inflection: of two Latin-script
 * words, when only one ends in a derivational suffix (-er, -or, -ist, -ing,
 * -ion, -ment, -ry...), they never merge. "design" / "designer", "massage" /
 * "massager", "videography" / "videographer", "dentist" / "dentistry" are
 * different searches, often for a different page (outside review of
 * 2026-11-28).
 * Numbers and short words must match exactly: "2025" is not "2026", "car" is
 * not "cat". With two words or more, at least one must match exactly.
 */

/** Lowercase, one kind of apostrophe, no punctuation, single spaces. */
export function normalizeTerm(term: string): string {
  return term
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’ʼʹ`´']/g, "'")
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}'\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const tokens = (term: string) => normalizeTerm(term).split(" ").filter(Boolean);

/*
  Quality v2 (lib/quality/switch.ts, REPORT.md Step 2.3): small words.

  The live test of 2026-11-29 found 57 groups like "consultants for marketing"
  / "consultants in marketing" - the same search, the same figures - kept as
  separate keywords, because every word had to pair. With `loose` set, the
  articles and the prepositions that do not change the search are left out
  before comparing, in the site's language and in English (keywords of any
  site come in English too), and the site language's own plural endings count
  as forms of the same word.

  Kept as words, because they change the search: directions ("to", "from",
  "da", "desde", "nach", "von"...), "without" in every language, "vs", "near",
  "not". Only the site's language is used, never all five at once: "la" is an
  article in Italian and Los Angeles in English, "die" a German article and an
  English word.

  Import-free, like the rest of this file: scripts/quality-clean-keywords.mjs
  imports it directly.
*/

export type LanguageCode = "en" | "es" | "fr" | "it" | "de";

const LANGUAGE_NAMES: Record<string, LanguageCode> = {
  en: "en", english: "en", inglese: "en", ingles: "en", anglais: "en", englisch: "en",
  es: "es", spanish: "es", espanol: "es", castellano: "es", spagnolo: "es", espagnol: "es", spanisch: "es",
  fr: "fr", french: "fr", francais: "fr", francese: "fr", frances: "fr", franzosisch: "fr",
  it: "it", italian: "it", italiano: "it", italien: "it", italienisch: "it",
  de: "de", german: "de", deutsch: "de", tedesco: "de", aleman: "de", allemand: "de",
};

/** The site's language as a two-letter code, for the five RepGet writes in; null for any other. */
export function languageCode(language: string | null | undefined): LanguageCode | null {
  const value = (language ?? "").trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (!value) return null;
  return LANGUAGE_NAMES[value] ?? LANGUAGE_NAMES[value.split(/[-_\s(]/)[0]] ?? null;
}

const SMALL_WORDS: Record<LanguageCode, string[]> = {
  en: ["the", "a", "an", "for", "in", "of", "on", "at", "with", "by", "and"],
  es: ["el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "en", "para", "por", "a", "al", "con", "y"],
  fr: ["le", "la", "les", "un", "une", "des", "du", "de", "en", "pour", "à", "a", "au", "aux", "dans", "sur", "avec", "et", "chez"],
  it: [
    "il", "lo", "la", "i", "gli", "le", "un", "uno", "una", "di", "del", "dello", "della", "dei", "degli", "delle",
    "a", "al", "allo", "alla", "ai", "agli", "alle", "in", "nel", "nello", "nella", "nei", "negli", "nelle",
    "su", "sul", "sullo", "sulla", "sui", "sugli", "sulle", "per", "con", "e", "ed",
  ],
  de: [
    "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines",
    "für", "in", "im", "am", "an", "auf", "mit", "bei", "beim", "zum", "zur", "und",
  ],
};

/** An elided article or preposition in front of a word: "l'", "dell'", "d'", "un'", "qu'". */
const ELISION = /^(?:l|d|dell|dall|nell|sull|all|coll|un|quell|qu|c|j|m|n|s|t)'(.+)$/;

/** Compare with the small words left out, in this language (quality v2). Without it, today's strict comparison. */
export type LooseMatch = { language: string | null };

/** The words that carry the search: elisions opened ("dell'arte" -> "arte"), small words left out. All of them when nothing else is left. */
function coreTokens(term: string, loose: LooseMatch): string[] {
  const code = languageCode(loose.language);
  const words = tokens(term).map((word) => {
    if (code !== "it" && code !== "fr") return word;
    const match = ELISION.exec(word);
    return match ? match[1] : word;
  });
  const small = new Set([...SMALL_WORDS.en, ...(code ? SMALL_WORDS[code] : [])]);
  const core = words.filter((word) => !small.has(word));
  return core.length > 0 ? core : words;
}

/**
 * Plural endings of the site's own language, beyond the English s/es/ies the
 * strict comparison knows: Italian "costo" / "costi", "parco" / "parchi";
 * Spanish "luz" / "luces"; French "bijou" / "bijoux", "journal" / "journaux";
 * German "Kurs" / "Kurse", "Bild" / "Bilder", "Fotografin" / "Fotografinnen".
 */
function pluralOf(short: string, long: string, code: LanguageCode | null): boolean {
  // Spanish "luz" / "luces" is the one short word; four letters at least otherwise.
  if (code === "es") return short.length >= 3 && short.endsWith("z") && long === `${short.slice(0, -1)}ces`;
  if (short.length < 4) return false;
  switch (code) {
    case "it": {
      if (short.length === long.length && short.slice(0, -1) === long.slice(0, -1)) {
        const pair = [short.at(-1), long.at(-1)].sort().join("");
        return pair === "io" || pair === "ae" || pair === "ei";
      }
      const stem = short.slice(0, -1);
      return (/[cg]o$/.test(short) && long === `${stem}hi`) || (/[cg]a$/.test(short) && long === `${stem}he`);
    }
    case "fr":
      return (/(au|eu|ou)$/.test(short) && long === `${short}x`) || (short.endsWith("al") && long === `${short.slice(0, -2)}aux`);
    case "de":
      return ["e", "en", "n", "er", "nen"].some((ending) => long === `${short}${ending}`);
    default:
      return false;
  }
}

function commonPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

/** Edit distance, stopping early once it passes 1. */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

const isWord = (token: string) => /^\p{L}[\p{L}']*$/u.test(token);

/**
 * English derivational suffixes: endings that make a new word (a person, an
 * activity, a quality, a field) rather than a form of the same one. Checked
 * on Latin-script words only; a Cyrillic case ending is an inflection.
 */
const DERIVATIONAL = [
  "er", "or", "ist", "ing", "ion", "ism", "ment", "ness", "ity", "ry", "ship", "hood",
  "ee", "ian", "ive", "able", "ible", "ful", "less", "ous", "ize", "ise", "ology",
];
const LATIN = /^[a-z']+$/;

/** The word without an English plural ending: "agencies" -> "agency", "boxes" -> "box", "shoes" -> "shoe". */
function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && /(s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/**
 * True when only one of two Latin-script words carries a derivational suffix
 * ("design" / "designer"): different words, however close their spelling.
 * Compared without plural endings, so "designer" / "designers" stay one.
 */
export function derivedPair(a: string, b: string): boolean {
  if (!LATIN.test(a) || !LATIN.test(b)) return false;
  const x = singular(a);
  const y = singular(b);
  if (x === y) return false;
  const ends = (word: string, suffix: string) => word.length - suffix.length >= 3 && word.endsWith(suffix);
  return DERIVATIONAL.some((suffix) => ends(x, suffix) !== ends(y, suffix));
}

export function sameWord(a: string, b: string, loose?: LooseMatch): boolean {
  if (a === b) return true;
  if (!isWord(a) || !isWord(b)) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length >= 3 && (long === `${short}s` || long === `${short}es`)) return true;
  if (short.length >= 3 && short.endsWith("y") && long === `${short.slice(0, -1)}ies`) return true;
  if (loose && pluralOf(short, long, languageCode(loose.language))) return true;
  if (derivedPair(a, b)) return false;
  if (short.length < 5) return false;
  if (commonPrefix(a, b) >= Math.max(5, long.length - 2)) return true;
  return short.length >= 6 && a.slice(0, 3) === b.slice(0, 3) && withinOneEdit(a, b);
}

/**
 * True when two keywords are the same search written differently. With
 * `loose` (quality v2), compared without their small words (coreTokens).
 */
export function areVariants(a: string, b: string, loose?: LooseMatch): boolean {
  const left = loose ? coreTokens(a, loose) : tokens(a);
  const right = loose ? coreTokens(b, loose) : tokens(b);
  if (left.length === 0 || left.length !== right.length) return false;
  if (left.join(" ") === right.join(" ")) return true;

  // Pair every word on the left with a word on the right, exact pairs first.
  const free = [...right];
  let exact = 0;
  const unmatched: string[] = [];
  for (const word of left) {
    const at = free.indexOf(word);
    if (at >= 0) {
      free.splice(at, 1);
      exact++;
    } else {
      unmatched.push(word);
    }
  }
  for (const word of unmatched) {
    const at = free.findIndex((other) => sameWord(word, other, loose));
    if (at < 0) return false;
    free.splice(at, 1);
  }
  return left.length === 1 || exact > 0;
}

/**
 * Only words that could pair are compared: the same number of words, each
 * starting with the same two letters. Keeps a Scale site's 1,200 keywords
 * from becoming 700,000 comparisons.
 */
function bucketOf(term: string, loose?: LooseMatch): string {
  const words = loose ? coreTokens(term, loose) : tokens(term);
  return `${words.length}|${words.map((word) => word.slice(0, 2)).sort().join(" ")}`;
}

export type VariantRow = {
  term: string;
  volume: number | null;
  source?: string | null;
  /** Must stand for its group: an article or a planned topic already targets it. */
  pinned?: boolean;
};

/**
 * Which row of a group stands for it: one the customer typed (their wording
 * is theirs), then one an article already targets, then the most searched, then one with any measurement, then the
 * shortest, then alphabetical - so the answer never depends on input order.
 */
function better<T extends VariantRow>(a: T, b: T): T {
  const manual = (row: T) => (row.source === "manual" ? 2 : row.pinned ? 1 : 0);
  if (manual(a) !== manual(b)) return manual(a) > manual(b) ? a : b;
  const volume = (row: T) => row.volume ?? -1;
  if (volume(a) !== volume(b)) return volume(a) > volume(b) ? a : b;
  if (a.term.length !== b.term.length) return a.term.length < b.term.length ? a : b;
  return a.term <= b.term ? a : b;
}

/**
 * The rows with variants folded together: one per search, the best form of
 * each (`better`), in the input order of the kept rows. `mergedInto` maps
 * each dropped term to the term that stands for it.
 */
export function mergeVariants<T extends VariantRow>(rows: T[], loose?: LooseMatch): { kept: T[]; mergedInto: Map<string, string> } {
  const parent = rows.map((_, index) => index);
  const find = (index: number): number => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };

  const buckets = new Map<string, number[]>();
  rows.forEach((row, index) => {
    const key = bucketOf(row.term, loose);
    buckets.set(key, [...(buckets.get(key) ?? []), index]);
  });
  for (const members of buckets.values()) {
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const a = find(members[i]);
        const b = find(members[j]);
        if (a !== b && areVariants(rows[members[i]].term, rows[members[j]].term, loose)) parent[b] = a;
      }
    }
  }

  const best = new Map<number, T>();
  rows.forEach((row, index) => {
    const root = find(index);
    const current = best.get(root);
    best.set(root, current ? better(current, row) : row);
  });

  const keptTerms = new Set([...best.values()].map((row) => row.term));
  const mergedInto = new Map<string, string>();
  rows.forEach((row, index) => {
    const winner = best.get(find(index))!;
    if (row.term !== winner.term) mergedInto.set(row.term, winner.term);
  });
  const seen = new Set<string>();
  const kept = rows.filter((row) => {
    if (!keptTerms.has(row.term) || seen.has(row.term)) return false;
    seen.add(row.term);
    return true;
  });
  return { kept, mergedInto };
}

/** The first existing keyword `term` is a variant of, or null. */
export function variantOf(term: string, existing: string[], loose?: LooseMatch): string | null {
  const key = bucketOf(term, loose);
  return existing.find((other) => other !== term && bucketOf(other, loose) === key && areVariants(term, other, loose)) ?? null;
}
