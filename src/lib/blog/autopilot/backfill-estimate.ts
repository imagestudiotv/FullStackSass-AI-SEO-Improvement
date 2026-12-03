/**
 * What translating the blog's existing English posts into a new language
 * would cost, before anything is spent (scripts/blog-translation-backfill.ts;
 * Romanian joined the blog languages on 2026-12-02). Pure, so the estimate
 * can be tested and shown without a database or an API key.
 *
 * The translation runs exactly as the autopilot's does (lib/blog/autopilot/
 * translate.ts): one call for the fields, then one per part of the body, on
 * MODELS.BLOG_TRANSLATION at medium effort. The estimate counts characters,
 * not tokens, so it is deliberately generous:
 *  - about 3.5 English characters a token (HTML included);
 *  - each call re-sends the translator's instructions (about 800 tokens);
 *  - the answer is about twice the source in tokens: Romanian runs longer than
 *    English and its diacritics cost extra tokens, and the model thinks a little
 *    first at medium effort.
 * The real cost is recorded per call when it runs; this is the ceiling to
 * expect, not a quote.
 */

/** Claude Opus 5.5's published prices, $ per million tokens (the same table as lib/blog/autopilot/model.ts). */
export const BACKFILL_RATES = { model: "claude-opus-5-5", input: 4, output: 20 } as const;

const CHARS_PER_TOKEN = 3.5;
const INSTRUCTION_TOKENS = 800;
const OUTPUT_FACTOR = 2;

export type BackfillPostSize = {
  /** The fields translated in the first call: title, SEO title, description, short answer, keywords, FAQs. */
  fieldsChars: number;
  bodyChars: number;
  /** Parts the body is translated in (bodySlices). */
  bodyParts: number;
};

export type BackfillEstimate = { calls: number; inputTokens: number; outputTokens: number; usd: number };

export function estimateTranslation(post: BackfillPostSize): BackfillEstimate {
  const calls = 1 + Math.max(1, post.bodyParts);
  const sourceTokens = Math.ceil((post.fieldsChars + post.bodyChars) / CHARS_PER_TOKEN);
  // The fields' translated title and keywords go with every body part, as the glossary.
  const glossaryTokens = Math.ceil(Math.min(post.fieldsChars, 600) / CHARS_PER_TOKEN) * (calls - 1);
  const inputTokens = calls * INSTRUCTION_TOKENS + sourceTokens + glossaryTokens;
  const outputTokens = Math.ceil(sourceTokens * OUTPUT_FACTOR);
  const usd = (inputTokens * BACKFILL_RATES.input + outputTokens * BACKFILL_RATES.output) / 1_000_000;
  return { calls, inputTokens, outputTokens, usd };
}

export function sumEstimates(estimates: BackfillEstimate[]): BackfillEstimate {
  return estimates.reduce(
    (total, one) => ({
      calls: total.calls + one.calls,
      inputTokens: total.inputTokens + one.inputTokens,
      outputTokens: total.outputTokens + one.outputTokens,
      usd: total.usd + one.usd,
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, usd: 0 },
  );
}
