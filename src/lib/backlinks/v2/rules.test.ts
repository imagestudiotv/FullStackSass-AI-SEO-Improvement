import { describe, expect, it } from "vitest";

import { graphBlocks, hostCapReached, isSwap, loopPath, MAX_PARTNER_LINKS_PER_ARTICLE, repeatsHost, type LinkEdge } from "./rules";

/** Backlink matching v2: link swaps, indirect loops, caps and diversity. */

const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const edge = (host: string, target: string, days = 1): LinkEdge => ({ host, target, at: ago(days) });

describe("swap", () => {
  it("refuses A -> B when B -> A exists, however old", () => {
    expect(isSwap([edge("B", "A", 900)], "A", "B")).toBe(true);
    expect(isSwap([edge("A", "B")], "A", "B")).toBe(false);
    expect(isSwap([edge("B", "C")], "A", "B")).toBe(false);
  });
});

describe("loops", () => {
  it("finds B -> C -> A (two links) within 90 days", () => {
    expect(loopPath([edge("B", "C"), edge("C", "A")], "A", "B", NOW)).toEqual(["B", "C", "A"]);
  });

  it("finds B -> C -> D -> A (three links)", () => {
    expect(loopPath([edge("B", "C"), edge("C", "D"), edge("D", "A")], "A", "B", NOW)).toEqual(["B", "C", "D", "A"]);
  });

  it("ignores chains older than 90 days and longer than three links", () => {
    expect(loopPath([edge("B", "C", 120), edge("C", "A")], "A", "B", NOW)).toBeNull();
    expect(loopPath([edge("B", "C"), edge("C", "D"), edge("D", "E"), edge("E", "A")], "A", "B", NOW)).toBeNull();
  });

  it("leaves the direct link to the swap rule, and does not loop forever on cycles elsewhere", () => {
    expect(loopPath([edge("B", "A")], "A", "B", NOW)).toBeNull();
    expect(loopPath([edge("B", "C"), edge("C", "B"), edge("C", "D")], "A", "B", NOW)).toBeNull();
  });
});

describe("caps and diversity", () => {
  it("a host's monthly cap is reached at the cap (0 = no cap)", () => {
    expect(hostCapReached(3, 4)).toBe(false);
    expect(hostCapReached(4, 4)).toBe(true);
    expect(hostCapReached(50, 0)).toBe(false);
  });

  it("the same target is not linked from the same host twice in 180 days", () => {
    expect(repeatsHost([edge("A", "B", 170)], "A", "B", NOW)).toBe(true);
    expect(repeatsHost([edge("A", "B", 200)], "A", "B", NOW)).toBe(false);
    expect(repeatsHost([edge("C", "B", 10)], "A", "B", NOW)).toBe(false);
  });

  it("graphBlocks lists every broken rule in a fixed order", () => {
    const edges = [edge("B", "A"), edge("A", "B", 30)];
    expect(graphBlocks({ edges, host: "A", target: "B", hostedThisMonth: 4, cap: 4, partnerLinksInArticle: MAX_PARTNER_LINKS_PER_ARTICLE }, NOW)).toEqual([
      "swap",
      "cap",
      "repeat_host",
      "article_full",
    ]);
    expect(graphBlocks({ edges: [edge("B", "C"), edge("C", "A")], host: "A", target: "B", hostedThisMonth: 0, cap: 4, partnerLinksInArticle: 1 }, NOW)).toEqual([
      "loop",
    ]);
    expect(graphBlocks({ edges: [], host: "A", target: "B", hostedThisMonth: 0, cap: 4 }, NOW)).toEqual([]);
  });

  it("allows at most two partner links per article", () => {
    expect(MAX_PARTNER_LINKS_PER_ARTICLE).toBe(2);
  });
});
