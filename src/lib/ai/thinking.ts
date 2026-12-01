/**
 * Opus 5.5 always thinks: a request that turns thinking off, or sets a
 * thinking budget, gets a 400, and `output_config.effort` is the only
 * control. The thinking also counts toward max_tokens. The jobs that ran on
 * Haiku, or on Sonnet with thinking off (sorting keywords into topics, the
 * calendar, short drafts), run at this effort - little thinking, fast - with
 * THINKING_ROOM added to a max_tokens sized for the answer alone.
 */
export const QUICK_EFFORT = "low" as const;
export const THINKING_ROOM = 4_000;
