/**
 * Is a short comment English? A cheap word count, no AI (live test, 15 Dec:
 * two posts showed the team's comments in Spanish, French, Romanian and
 * German on every language version; the discussion is shared, and the team
 * writes in English - lib/blog/team-engagement.ts).
 *
 * Counts words that are common in English and absent from the blog's other
 * languages, against words common in Spanish, French, Italian, German and
 * Romanian and absent from English, plus letters English does not use. Words
 * two languages share ("a", "in", "an", "will", "come", "per", "plus") are
 * left out of both lists, so a single shared word never decides.
 *
 * Used two ways:
 *  - looksEnglish: the team's new comments must pass it before they are
 *    posted (checkedComment), so the model cannot slip into the article's
 *    language even when no English version exists;
 *  - scripts/blog/rewrite-team-comments-english.mts: the comments that fail it
 *    are the candidates, which the model then confirms before rewriting.
 *
 * Pure: no database, no "server-only", so the script loads it as it is.
 */

/** Also the base of the content plan's title check (lib/keywords/title-language.ts). */
export const ENGLISH = new Set([
  "the", "and", "of", "to", "is", "are", "be", "been", "you", "your", "yours", "it", "its", "that", "this", "these", "those",
  "for", "with", "what", "when", "where", "which", "who", "why", "how", "if", "about", "from", "they", "their", "them", "not", "but",
  "can", "could", "would", "should", "have", "has", "had", "than", "then", "at", "by", "or", "just", "because", "most", "more", "much",
  "our", "we", "my", "do", "does", "did", "first", "one", "any", "every", "people", "customers", "search",
  "into", "out", "up", "on", "only", "like", "make", "makes", "still", "there", "here", "whether", "small", "business",
]);

const FOREIGN = new Set([
  // Spanish
  "el", "los", "las", "que", "y", "en", "una", "para", "con", "por", "es", "su", "sus", "lo", "del", "al", "más", "pero", "como",
  "esta", "este", "muy", "también", "cuando", "porque", "nuestro", "nuestra", "sitio", "página", "clientes",
  // French
  "le", "les", "des", "du", "et", "est", "pour", "avec", "sur", "qui", "dans", "pas", "vous", "votre", "nous", "cette", "aux",
  "être", "très", "aussi", "mais", "ou", "où", "c'est", "d'un", "d'une", "l'article",
  // Italian
  "il", "di", "che", "è", "della", "dei", "delle", "nel", "nella", "alla", "sono", "più", "questo", "questa", "anche", "perché",
  "gli", "degli", "ogni", "molto", "sito",
  // German
  "der", "das", "und", "ist", "nicht", "mit", "für", "ein", "eine", "einen", "den", "dem", "des", "auf", "sich", "auch", "wir",
  "ihr", "ihre", "zu", "von", "wie", "oder", "bei", "dass", "sehr", "kunden", "seite", "ich",
  // Romanian
  "și", "în", "cu", "pe", "este", "sunt", "nu", "că", "pentru", "mai", "ce", "se", "lor", "dacă", "sau",
  "acest", "această", "fiecare", "site-ul", "clienții",
  // Words several of them share
  "la", "de", "un",
]);

/** Letters the other languages use and English (almost) never does. */
const ACCENTS = /[àáâãäåçèéêëìíîïñòóôõöùúûüýÿășțşţßœæ¿¡]/giu;

export type LanguageSignals = { english: number; foreign: number; accents: number };

export function languageSignals(text: string): LanguageSignals {
  const words = text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .split(/[^\p{L}'-]+/u)
    .map((word) => word.replace(/^['-]+|['-]+$/g, ""))
    .filter(Boolean);
  let english = 0;
  let foreign = 0;
  for (const word of words) {
    if (ENGLISH.has(word)) english += 1;
    else if (FOREIGN.has(word)) foreign += 1;
  }
  return { english, foreign, accents: (text.match(ACCENTS) ?? []).length };
}

/**
 * True for a comment written in English: at least two English words, more
 * than twice as many as the other languages' words, and at most two accented
 * letters (a "café" or a name may appear in English).
 */
export function looksEnglish(text: string): boolean {
  const { english, foreign, accents } = languageSignals(text);
  return english >= 2 && foreign * 2 < english && accents <= 2;
}
