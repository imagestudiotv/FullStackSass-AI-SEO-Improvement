import { describe, expect, it } from "vitest";

import { analyticsCsv, csvField, labelPositions, monthList, parseAnalyticsRange, sourceShares, viewSource } from "./stats-rules";

describe("the discovery source of a profile view", () => {
  const site = "www.repget.com";
  it.each([
    [null, "direct"],
    ["", "direct"],
    ["not a url", "direct"],
    ["https://www.repget.com/network/explore", "explore"],
    ["https://www.repget.com/it/network/explore?category=retail", "explore"],
    ["https://repget.com/network", "feed"],
    ["https://www.repget.com/network?sort=new", "feed"],
    ["https://www.repget.com/de/network/", "feed"],
    ["https://www.repget.com/post/11111111-1111-4111-8111-111111111111", "feed"],
    ["https://www.repget.com/network/trending", "feed"],
    ["https://www.repget.com/@other-shop", "direct"],
    ["https://www.repget.com/network/messages", "direct"],
    ["https://www.google.com/", "search"],
    ["https://www.google.co.uk/", "search"],
    ["https://duckduckgo.com/", "search"],
    ["https://www.bing.com/search?q=x", "search"],
    ["https://news.ycombinator.com/item?id=1", "direct"],
    ["https://google.example.com/", "direct"],
  ] as const)("%s is %s", (referer, source) => {
    expect(viewSource(referer, site)).toBe(source);
  });

  it("treats the site's own host with a port as its own", () => {
    expect(viewSource("http://localhost:3001/network/explore", "localhost:3001")).toBe("explore");
  });

  it("shares add up from the counts, 0 each when there are none", () => {
    expect(sourceShares({ explore: 43, feed: 29, direct: 17, search: 11 })).toEqual({ explore: 43, feed: 29, direct: 17, search: 11 });
    expect(sourceShares({ explore: 1, feed: 1, direct: 0, search: 0 })).toEqual({ explore: 50, feed: 50, direct: 0, search: 0 });
    expect(sourceShares({ explore: 0, feed: 0, direct: 0, search: 0 })).toEqual({ explore: 0, feed: 0, direct: 0, search: 0 });
  });
});

describe("analytics ranges", () => {
  it("knows 7, 30, 90 days and All time, else 30 (the design's default)", () => {
    expect(parseAnalyticsRange("30")).toBe("30");
    expect(parseAnalyticsRange("all")).toBe("all");
    expect(parseAnalyticsRange("365")).toBe("30");
    expect(parseAnalyticsRange(undefined)).toBe("30");
  });

  it("lists every UTC month of the all-time chart, at least one", () => {
    expect(monthList(new Date("2026-10-20T10:00:00Z"), new Date("2027-01-02T00:00:00Z"))).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(monthList(new Date("2026-12-31T23:00:00Z"), new Date("2026-12-05T00:00:00Z"))).toEqual(["2026-12"]);
  });

  it("puts the four chart labels at the first, a third, two thirds and the last point", () => {
    expect(labelPositions(7)).toEqual([0, 2, 4, 6]);
    expect(labelPositions(1)).toEqual([0, 0, 0, 0]);
    expect(labelPositions(0)).toEqual([]);
  });
});

describe("the analytics CSV", () => {
  it("writes Metric,Period,Value rows with CRLF ends", () => {
    expect(
      analyticsCsv(
        ["Metric", "Period", "Value"],
        [
          ["Profile views", "7 days", 12],
          ["Website clicks", "7 days", 3],
        ],
      ),
    ).toBe("Metric,Period,Value\r\nProfile views,7 days,12\r\nWebsite clicks,7 days,3\r\n");
  });

  it("quotes commas and quotes and neutralises spreadsheet formulas", () => {
    expect(csvField('a, "b"')).toBe('"a, ""b"""');
    expect(csvField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvField(-3)).toBe("-3");
  });
});
