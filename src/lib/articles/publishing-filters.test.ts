import { describe, expect, it } from "vitest";

import {
  ARTICLE_FILTERS,
  articleFilterCount,
  matchesArticleFilter,
  matchesCalendarFilter,
  parseArticleFilter,
  parseResearchTab,
  sortByQueue,
} from "./publishing-filters";
import { emptyCounts, type QueueState } from "./publishing-queue-state";

/** The Planned Articles filter bars (client design, 2026-12-04). */
describe("Articles tab filters", () => {
  it("'Ready' is ready to publish plus ready to review, nothing else", () => {
    expect(matchesArticleFilter("approved", "ready")).toBe(true);
    expect(matchesArticleFilter("review", "ready")).toBe(true);
    for (const state of ["warning", "scheduled", "published", "planned", "writing"] as const) {
      expect(matchesArticleFilter(state, "ready")).toBe(false);
    }
  });

  it("a single-state filter shows that state only", () => {
    expect(matchesArticleFilter("approved", "approved")).toBe(true);
    expect(matchesArticleFilter("review", "approved")).toBe(false);
    expect(matchesArticleFilter("warning", "warning")).toBe(true);
    expect(matchesArticleFilter("published", "review")).toBe(false);
  });

  it("an article without a state (a translation) shows under All articles only", () => {
    for (const filter of ARTICLE_FILTERS) {
      expect(matchesArticleFilter(undefined, filter)).toBe(filter === "all");
    }
  });

  it("counts what each chip would show", () => {
    const counts = { ...emptyCounts(), approved: 2, review: 3, warning: 1, published: 7 };
    expect(articleFilterCount("ready", counts, 20)).toBe(5);
    expect(articleFilterCount("approved", counts, 20)).toBe(2);
    expect(articleFilterCount("warning", counts, 20)).toBe(1);
    expect(articleFilterCount("all", counts, 20)).toBe(20);
  });
});

describe("calendar filters", () => {
  it("'all' keeps planned topics; a state keeps itself", () => {
    expect(matchesCalendarFilter("planned", "all")).toBe(true);
    expect(matchesCalendarFilter("approved", "approved")).toBe(true);
    expect(matchesCalendarFilter("planned", "approved")).toBe(false);
  });
});

describe("the address", () => {
  it("reads ?tab=articles&filter=ready and ignores anything else", () => {
    expect(parseResearchTab("articles")).toBe("articles");
    expect(parseResearchTab("queue")).toBeNull();
    expect(parseResearchTab(["articles"])).toBeNull();
    expect(parseArticleFilter("ready")).toBe("ready");
    expect(parseArticleFilter("scheduled")).toBeNull();
    expect(parseArticleFilter(undefined)).toBeNull();
  });
});

describe("sortByQueue", () => {
  it("puts ready to publish first, then to review, keeping the order within a state", () => {
    const rows: { id: string; state: QueueState | undefined }[] = [
      { id: "1", state: "planned" },
      { id: "2", state: "review" },
      { id: "3", state: undefined },
      { id: "4", state: "approved" },
      { id: "5", state: "review" },
      { id: "6", state: "warning" },
    ];
    expect(sortByQueue(rows, (row) => row.state).map((row) => row.id)).toEqual(["4", "2", "5", "6", "1", "3"]);
  });
});
