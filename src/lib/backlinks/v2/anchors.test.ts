import { describe, expect, it } from "vitest";

import { anchorAllowed, anchorCandidates, brandNames, chooseAnchor, findWords, type AnchorUse } from "./anchors";

/** Backlink matching v2: anchor kinds and variety per target page. */

const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

const terms = {
  brands: ["Bright Smile"],
  exact: ["teeth whitening"],
  keywords: new Set(["teeth", "whitening", "dentist", "enamel"]),
  topicWords: new Set(["dental", "gentle", "checkup", "clinic"]),
};

const paragraph = [
  "Bright Smile offers teeth whitening at home, and a safe enamel treatment for sensitive teeth. A gentle dental checkup comes first.",
];

describe("anchorCandidates", () => {
  const found = anchorCandidates(paragraph, terms);
  const of = (kind: string) => found.filter((c) => c.kind === kind).map((c) => c.anchor);

  it("offers every kind the words allow, as written in the text", () => {
    expect(of("branded")).toEqual(["Bright Smile"]);
    expect(of("exact")).toEqual(["teeth whitening"]);
    expect(of("partial").length).toBeGreaterThan(0);
    expect(of("partial")).not.toContain("teeth whitening");
    expect(of("natural")).toContain("gentle dental checkup");
  });

  it("never crosses punctuation and never starts or ends on a filler word", () => {
    for (const candidate of found) {
      expect(candidate.anchor).not.toMatch(/[,.]/);
      expect(candidate.anchor).not.toMatch(/^(a|and|at|for|the)\b/i);
      expect(candidate.anchor.split(/\s+/).length).toBeLessThanOrEqual(4);
    }
  });

  it("does not span two text nodes", () => {
    const split = anchorCandidates(["Professional teeth", "whitening today"], { ...terms, brands: [] });
    expect(split.some((c) => c.anchor === "teeth whitening")).toBe(false);
  });
});

describe("chooseAnchor", () => {
  const candidates = [
    { anchor: "teeth whitening", kind: "exact" as const, strength: 1 },
    { anchor: "safe enamel treatment", kind: "partial" as const, strength: 0.7 },
    { anchor: "gentle dental checkup", kind: "natural" as const, strength: 0.7 },
    { anchor: "Bright Smile", kind: "branded" as const, strength: 1 },
  ];

  it("prefers a natural phrase when nothing was used yet (exact last)", () => {
    expect(chooseAnchor(candidates, [], NOW)?.kind).toBe("natural");
  });

  it("rotates to the kind used least over 90 days", () => {
    const history: AnchorUse[] = [
      { anchor: "a natural one", kind: "natural", at: ago(10) },
      { anchor: "another phrase", kind: "partial", at: ago(20) },
    ];
    expect(chooseAnchor(candidates, history, NOW)?.kind).toBe("branded");
  });

  it("never repeats an exact-match anchor within 90 days", () => {
    const history: AnchorUse[] = [
      { anchor: "whitening teeth", kind: "exact", at: ago(30) },
      { anchor: "x", kind: "natural", at: ago(1) },
      { anchor: "y", kind: "partial", at: ago(1) },
      { anchor: "z", kind: "branded", at: ago(1) },
    ];
    expect(anchorAllowed(candidates[0], history)).toBe(false);
    expect(chooseAnchor([candidates[0]], history, NOW)).toBeNull();
    // Older than 90 days: allowed again.
    expect(chooseAnchor([candidates[0]], [{ anchor: "teeth whitening", kind: "exact", at: ago(120) }], NOW)?.anchor).toBe("teeth whitening");
  });

  it("never uses the same words twice for the same target within 90 days", () => {
    const history: AnchorUse[] = [{ anchor: "Gentle  Dental checkup", kind: "natural", at: ago(5) }];
    expect(chooseAnchor([candidates[2]], history, NOW)).toBeNull();
    expect(chooseAnchor(candidates, history, NOW)?.anchor).not.toBe("gentle dental checkup");
  });
});

describe("helpers", () => {
  it("findWords matches whole words, any case and spacing", () => {
    expect(findWords("Our Teeth   Whitening kit", "teeth whitening")).toBe("Teeth   Whitening");
    expect(findWords("teethwhitening", "teeth")).toBeNull();
  });

  it("brandNames gives the brand and the domain's name", () => {
    expect(brandNames("Bright Smile", "www.bright-smile.co.uk")).toEqual(["Bright Smile"]);
    expect(brandNames(null, "acme-dental.com")).toEqual(["acme dental"]);
    expect(brandNames("  ", "ab.io")).toEqual([]);
  });
});
