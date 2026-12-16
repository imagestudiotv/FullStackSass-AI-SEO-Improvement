import { describe, expect, it } from "vitest";

import { articleStateLines, deletedLine, emptyArticleCounts, waitText, type ArticleCounts } from "./article-state";

const added = new Date("2026-12-05T04:47:57Z");
const of = (counts: Partial<ArticleCounts>) => ({ ...emptyArticleCounts(), ...counts });
const base = { counts: of({ ready: 1 }), firstReadyAt: null, createdAt: added, cms: "none" };

describe("articleStateLines", () => {
  it("pyrexxai.com: ready in 10 minutes, not published because nothing is connected", () => {
    expect(articleStateLines({ ...base, firstReadyAt: new Date("2026-12-05T04:57:52Z") })).toEqual([
      "First ready in 10 min",
      "1 ready",
      "Not published: no CMS connected",
    ]);
  });

  it("a connected site with live, ready and held articles", () => {
    expect(
      articleStateLines({ ...base, counts: of({ live: 2, ready: 2, held: 1 }), cms: "plugin", firstReadyAt: new Date(added.getTime() + 3 * 3_600_000) }),
    ).toEqual(["First ready in 3 h", "2 live · 2 ready · 1 with the team"]);
  });

  it("only held for the team: no first-ready time, no CMS hint", () => {
    expect(articleStateLines({ ...base, counts: of({ held: 1 }) })).toEqual(["1 with the team"]);
  });

  it("no articles: nothing (the 'No article yet' reason covers it)", () => {
    expect(articleStateLines({ ...base, counts: of({}) })).toEqual([]);
  });

  it("what is not ready is never called ready, and an unanswered check says unknown", () => {
    expect(articleStateLines({ ...base, counts: of({ failed: 1, queued: 1, writing: 1 }) })).toEqual(["1 being written · 1 queued · 1 failed"]);
    const sent = { ...base, counts: of({ draft: 1, unconfirmed: 1 }), cms: "plugin" };
    expect(articleStateLines(sent)).toEqual(["1 sent as a draft · 1 sent, not confirmed live"]);
    expect(articleStateLines({ ...sent, lookupFailed: true })[1]).toMatch(/unknown/);
    // Nothing that could have gone live: nothing unknown.
    expect(articleStateLines({ ...base, counts: of({ live: 1 }), lookupFailed: true })).toEqual(["1 live"]);
  });
});

describe("deletedLine", () => {
  it("says what was written where articles were deleted, and nothing elsewhere", () => {
    expect(deletedLine({ articlesWritten: 0, articlesDeleted: 1 })).toBe("1 written, 1 deleted");
    expect(deletedLine({ articlesWritten: 4, articlesDeleted: 2 })).toBe("6 written, 2 deleted");
    expect(deletedLine({ articlesWritten: 4, articlesDeleted: 0 })).toBeNull();
    expect(deletedLine({ articlesWritten: 0, articlesDeleted: 2, deletedByTeam: 1 })).toBe("2 written, 2 deleted (1 by the team)");
  });
});

describe("waitText", () => {
  it("minutes, hours, days", () => {
    expect(waitText(20_000)).toBe("1 min");
    expect(waitText(59 * 60_000)).toBe("59 min");
    expect(waitText(36 * 3_600_000)).toBe("36 h");
    expect(waitText(9 * 86_400_000)).toBe("9 days");
  });
});
