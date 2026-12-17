/**
 * How long an article is (client, 2026-12-17: "there is word limit to take in
 * consideration"). The numbers are here and nowhere else.
 */

export type WordRange = { min: number; max: number };

/** Every article of a Free website, whatever is saved in its settings. */
export const FREE_WORDS: WordRange = { min: 800, max: 1000 };
/** A paid website that chose no length. PENDING the client's answer. */
export const STANDARD_WORDS = 1500;

export type ArticleLength = {
  /** What the writer aims for. */
  targetWordCount: number;
  /** The limits the finished text is held to; null: none, only the aim. */
  wordRange: WordRange | null;
};

/** The length of the next article. `chosen`: the number saved in the website's settings, null when the customer set none. */
export function articleLength(input: { free: boolean; chosen: number | null }): ArticleLength {
  if (input.free) return { targetWordCount: Math.round((FREE_WORDS.min + FREE_WORDS.max) / 2), wordRange: FREE_WORDS };
  return { targetWordCount: input.chosen && input.chosen > 0 ? input.chosen : STANDARD_WORDS, wordRange: null };
}

const number = (value: number) => value.toLocaleString("en-US");

/** The limits as the writer and every later edit are told them. */
export function rangeInstruction(range: WordRange): string {
  return `Length: the complete article is between ${number(range.min)} and ${number(range.max)} words, aiming for about ${number(Math.round((range.min + range.max) / 2))}. Everything counts: opening, headings, lists, tables, short summary and questions. This limit comes before any other length, number of sections or number of questions in these instructions: plan 3-4 sections and at most 3 questions, and say less instead of writing shorter answers to everything. Finish every sentence and the article itself.`;
}

/** For an edit of the finished text: it must not push the article out of its limits. */
export const keepRangeRule = (range: WordRange | null | undefined): string | null =>
  range ? `The finished article stays between ${number(range.min)} and ${number(range.max)} words in total. Where something has to be added, shorten something less useful.` : null;

/** How many words the text is outside its limits; 0 within them. */
export function wordsOutside(words: number, range: WordRange): number {
  return Math.max(0, range.min - words, words - range.max);
}
