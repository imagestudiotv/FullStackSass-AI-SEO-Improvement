import { describe, expect, it } from "vitest";

import { articleStateLines, deletedLine, waitText } from "./article-state";

const added = new Date("2026-12-05T04:47:57Z");
const base = { articleCount: 1, articlesLive: 0, articlesHeld: 0, firstReadyAt: null, createdAt: added, cms: "none" };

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
      articleStateLines({ ...base, articleCount: 5, articlesLive: 2, articlesHeld: 1, cms: "plugin", firstReadyAt: new Date(added.getTime() + 3 * 3_600_000) }),
    ).toEqual(["First ready in 3 h", "2 live · 2 ready · 1 with the team"]);
  });

  it("only held for the team: no first-ready time, no CMS hint", () => {
    expect(articleStateLines({ ...base, articlesHeld: 1 })).toEqual(["1 with the team"]);
  });

  it("no articles: nothing (the 'No article yet' reason covers it)", () => {
    expect(articleStateLines({ ...base, articleCount: 0 })).toEqual([]);
  });
});

describe("deletedLine", () => {
  it("says what was written where articles were deleted, and nothing elsewhere", () => {
    expect(deletedLine({ articlesWritten: 0, articlesDeleted: 1 })).toBe("1 written, 1 deleted");
    expect(deletedLine({ articlesWritten: 4, articlesDeleted: 2 })).toBe("6 written, 2 deleted");
    expect(deletedLine({ articlesWritten: 4, articlesDeleted: 0 })).toBeNull();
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
