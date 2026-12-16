import { describe, expect, it } from "vitest";

import { CATERER, MEASURED } from "./first-topics.fixtures";
import { difficultyTrust, isOutOfReach, knownDifficulty, rankKeywords, scoreKeyword } from "./score";

const base = { volume: 500, difficulty: 20, cpc: null };

describe("knownDifficulty", () => {
  it("reads the provider's 0 and anything unusable as unknown", () => {
    expect(knownDifficulty(0)).toBeNull();
    expect(knownDifficulty(null)).toBeNull();
    expect(knownDifficulty(undefined)).toBeNull();
    expect(knownDifficulty(Number.NaN)).toBeNull();
    expect(knownDifficulty(-3)).toBeNull();
    expect(knownDifficulty(34)).toBe(34);
    expect(knownDifficulty(140)).toBe(100);
  });
});

describe("scoreKeyword", () => {
  it("does not let an unmeasured 0 look like the easiest keyword", () => {
    const zero = scoreKeyword({ ...base, difficulty: 0, intent: "informational" });
    expect(zero).toBe(scoreKeyword({ ...base, difficulty: null, intent: "informational" }));
    expect(zero).toBe(scoreKeyword({ ...base, difficulty: 50, intent: "informational" }));
    expect(zero).toBeLessThan(scoreKeyword({ ...base, difficulty: 10, intent: "informational" }));
  });

  it("puts a business's buyers first, as before", () => {
    expect(scoreKeyword({ ...base, intent: "transactional" })).toBeGreaterThan(scoreKeyword({ ...base, intent: "informational" }));
    expect(scoreKeyword({ ...base, intent: "transactional" }, "business")).toBe(scoreKeyword({ ...base, intent: "transactional" }));
  });

  it("does not penalise a publisher's informational searches", () => {
    const informational = scoreKeyword({ ...base, intent: "informational" }, "publisher");
    expect(informational).toBeGreaterThan(scoreKeyword({ ...base, intent: "transactional" }, "publisher"));
    expect(informational).toBeGreaterThan(scoreKeyword({ ...base, intent: "commercial" }, "publisher"));
    expect(informational).toBeGreaterThan(scoreKeyword({ ...base, intent: "informational" }, "business"));
    expect(scoreKeyword({ ...base, intent: "navigational" }, "publisher")).toBeLessThan(informational);
  });

  it("ranks by site type", () => {
    const rows = [
      { term: "buy greeting cards", ...base, intent: "transactional" as const },
      { term: "birthday wishes for a colleague", ...base, intent: "informational" as const },
    ];
    expect(rankKeywords(rows, "publisher")[0].term).toBe("birthday wishes for a colleague");
    expect(rankKeywords(rows)[0].term).toBe("buy greeting cards");
  });
});

/*
  December 2026: 4 of 151 terms had a difficulty, and one of them, a dish at
  10, became a customer's first article for having been measured at all.
*/
describe("difficulty where the provider hardly measures any", () => {
  const order = (rows: typeof CATERER.rows) => rankKeywords(rows).map((row) => row.term);

  it("does not decide the order: the dish loses its lead over the caterer's own terms", () => {
    expect(difficultyTrust(CATERER.rows)).toBeCloseTo(4 / 72 / 0.5);
    const top = order(CATERER.rows);
    expect(top.indexOf("catering cluj")).toBeLessThan(top.indexOf("plăcintă"));
    // As it was: first, on the strength of a difficulty nothing could be compared with.
    const before = CATERER.rows.map((row) => ({ term: row.term, score: scoreKeyword(row) })).sort((a, b) => b.score - a.score);
    expect(before[0].term).toBe("plăcintă");
  });

  it("gives nearly the order the same terms have with no difficulty at all", () => {
    const none = order(CATERER.rows.map((row) => ({ ...row, difficulty: null })));
    expect(order(CATERER.rows).slice(0, 5)).toEqual(none.slice(0, 5));
  });

  it("still counts a measured hard keyword as hard", () => {
    const hard = { ...base, difficulty: 85, intent: "commercial" as const };
    expect(scoreKeyword(hard, "business", 0.05)).toBe(scoreKeyword(hard));
    expect(scoreKeyword(hard, "business", 0.05)).toBeLessThan(scoreKeyword({ ...hard, difficulty: null }));
  });

  it("changes nothing where at least half of the terms are measured", () => {
    const half = MEASURED.rows.map((row, i) => (i % 2 ? { ...row, difficulty: null } : row));
    for (const rows of [MEASURED.rows, half]) {
      expect(difficultyTrust(rows)).toBe(1);
      expect(rankKeywords(rows).map((row) => row.priorityScore)).toEqual(rows.map((row) => scoreKeyword(row)).sort((a, b) => b - a));
    }
    expect(difficultyTrust([])).toBe(1);
  });
});

describe("isOutOfReach", () => {
  it("never calls an unmeasured keyword out of reach or easy", () => {
    expect(isOutOfReach({ ...base, difficulty: 0, intent: null })).toBe(false);
    expect(isOutOfReach({ ...base, difficulty: 75, intent: null })).toBe(true);
  });
});
