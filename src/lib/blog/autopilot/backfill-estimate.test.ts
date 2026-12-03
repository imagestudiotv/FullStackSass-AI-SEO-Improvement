import { describe, expect, it } from "vitest";

import { BACKFILL_RATES, estimateTranslation, sumEstimates } from "./backfill-estimate";

describe("the translation backfill's cost estimate", () => {
  it("counts one call for the fields and one per body part, priced as Opus 5.5", () => {
    const estimate = estimateTranslation({ fieldsChars: 3_500, bodyChars: 35_000, bodyParts: 3 });
    expect(estimate.calls).toBe(4);
    // 11,000 source tokens, instructions on every call, the glossary on each part; twice the source back.
    expect(estimate.inputTokens).toBe(4 * 800 + 11_000 + 172 * 3);
    expect(estimate.outputTokens).toBe(22_000);
    expect(estimate.usd).toBeCloseTo((estimate.inputTokens * BACKFILL_RATES.input + 22_000 * BACKFILL_RATES.output) / 1_000_000, 6);
    expect(BACKFILL_RATES.model).toBe("claude-opus-5-5");
  });

  it("adds posts up", () => {
    const one = estimateTranslation({ fieldsChars: 1_000, bodyChars: 10_000, bodyParts: 1 });
    expect(sumEstimates([one, one])).toEqual({ calls: 4, inputTokens: one.inputTokens * 2, outputTokens: one.outputTokens * 2, usd: one.usd * 2 });
  });
});
