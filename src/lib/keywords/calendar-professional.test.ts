import { describe, expect, it } from "vitest";

import { dealSlots, PROFESSIONAL_EVERY } from "./calendar";
import type { KeywordCluster } from "./cluster";

/*
  Keywords for professionals (topic-fit.ts "for_professionals") are kept for
  expertise but planned sparingly - owner decision 2026-12-01: at most one
  article in five, never the first.
*/
const cluster = (name: string, terms: string[]): KeywordCluster => ({ name, pillarKeyword: terms[0], terms });

const buyerTopics = [
  cluster("Wedding photographer Rome", ["wedding photographer rome", "rome wedding photo prices", "elopement photographer rome"]),
  cluster("Wedding videographer", ["wedding videographer italy", "wedding film cost", "wedding video styles"]),
];
const proTopic = cluster("Camera settings", ["camera settings wedding", "flash setup wedding", "color grading wedding"]);
const pro = new Set(["camera settings wedding", "flash setup wedding", "color grading wedding"]);
const keywords = (slots: { keyword: string }[]) => slots.map((slot) => slot.keyword);

describe("dealSlots", () => {
  it("without keywords for professionals, deals round-robin exactly as before", () => {
    expect(keywords(dealSlots([...buyerTopics, proTopic], 4))).toEqual([
      "wedding photographer rome",
      "wedding videographer italy",
      "camera settings wedding",
      "rome wedding photo prices",
    ]);
  });

  it("gives them every fifth slot at most, never the first, buyer topics first", () => {
    // The professional topic ranks FIRST, yet the first article is a buyer one.
    const slots = keywords(dealSlots([proTopic, ...buyerTopics], 10, pro));
    expect(slots[0]).toBe("wedding photographer rome");
    expect(slots.filter((keyword) => pro.has(keyword))).toEqual(["camera settings wedding"]);
    expect(slots.indexOf("camera settings wedding")).toBe(PROFESSIONAL_EVERY - 1);
    // 6 buyer keywords and 1 professional: a shorter plan rather than more of them.
    expect(slots).toHaveLength(7);
  });

  it("keeps to one in five on a larger plan", () => {
    const many = Array.from({ length: 8 }, (_, i) => cluster(`Topic ${i}`, [`buyer ${i} a`, `buyer ${i} b`, `buyer ${i} c`]));
    const proMany = Array.from({ length: 4 }, (_, i) => cluster(`Pro ${i}`, [`pro ${i} a`, `pro ${i} b`]));
    const tagged = new Set(proMany.flatMap((c) => c.terms));
    const slots = keywords(dealSlots([...proMany, ...many], 30, tagged));
    expect(slots).toHaveLength(30);
    const positions = slots.flatMap((keyword, index) => (tagged.has(keyword) ? [index + 1] : []));
    expect(positions).toEqual([5, 10, 15, 20, 25, 30]);
  });

  it("matches the tag on the normalised keyword", () => {
    const slots = keywords(dealSlots([proTopic, ...buyerTopics], 3, new Set(["Camera Settings Wedding", "flash setup wedding", "color grading wedding"].map((t) => t.toLowerCase()))));
    expect(slots).not.toContain("camera settings wedding");
  });

  it("still plans a site whose keywords are all for professionals", () => {
    expect(keywords(dealSlots([proTopic], 2, pro))).toEqual(["camera settings wedding", "flash setup wedding"]);
  });
});
