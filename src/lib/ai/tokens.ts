/** The tokens one model call used, told by the function that made it as soon as the answer is there (lib/ai/call-usage.ts). */
export type CallTokens = { inputTokens: number; outputTokens: number };
export type OnUsage = (tokens: CallTokens) => void;

type Answer = { usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } | null };

/** The tokens of one answer; thinking is part of the output. */
export function tokensOf({ usage }: Answer): CallTokens {
  return {
    inputTokens: (usage?.input_tokens ?? 0) + (usage?.cache_read_input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0),
    outputTokens: usage?.output_tokens ?? 0,
  };
}
