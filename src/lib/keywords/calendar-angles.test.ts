import { describe, expect, it } from "vitest";

import { MAX_ANGLES_PER_KEYWORD, repeatSlots, withAngles } from "./calendar";
import type { KeywordCluster } from "./cluster";

/**
 * The Free 3-article flow plans about thirty titles from Free's ten search
 * terms: each keyword may come back with a different angle (12 Dec 2026).
 */

const cluster: KeywordCluster = { name: "Dental", pillarKeyword: "teeth whitening", terms: ["teeth whitening", "dental implants"] };
const slot = (keyword: string) => ({ cluster, keyword });

describe("repeatSlots", () => {
  it("deals every keyword again, in the same order, up to the limit", () => {
    expect(repeatSlots(["a", "b", "c"], 7)).toEqual(["a", "b", "c", "a", "b", "c", "a"]);
  });

  it("never gives one keyword more than MAX_ANGLES_PER_KEYWORD listings", () => {
    expect(MAX_ANGLES_PER_KEYWORD).toBe(3);
    expect(repeatSlots(["a", "b"], 30)).toEqual(["a", "b", "a", "b", "a", "b"]);
  });

  it("cuts to the limit and keeps an empty list empty", () => {
    expect(repeatSlots(["a", "b", "c"], 2)).toEqual(["a", "b"]);
    expect(repeatSlots([], 10)).toEqual([]);
  });
});

describe("withAngles", () => {
  const from = new Date("2026-12-12T09:00:00Z");
  const intent = new Map([["teeth whitening", "commercial"]]);

  it("gives each listing of a keyword its own title, in order, and dates them one after another", () => {
    const slots = [slot("teeth whitening"), slot("dental implants"), slot("teeth whitening"), slot("dental implants")];
    const angles = new Map([
      ["teeth whitening", ["Whitening: a guide", "Whitening costs"]],
      ["dental implants", ["Implants explained", "Implant mistakes"]],
    ]);
    const planned = withAngles(slots, 2, angles, intent, {}, from);
    expect(planned.map((item) => item.title)).toEqual(["Whitening: a guide", "Implants explained", "Whitening costs", "Implant mistakes"]);
    expect(planned[0]).toMatchObject({ targetKeyword: "teeth whitening", intent: "commercial", clusterName: "Dental" });
    expect(planned[1].intent).toBeNull();
    const times = planned.map((item) => item.scheduledFor.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("drops a repeat the model gave no title for, but keeps a first listing under its keyword", () => {
    const slots = [slot("teeth whitening"), slot("dental implants"), slot("teeth whitening"), slot("dental implants")];
    const angles = new Map([["teeth whitening", ["Whitening: a guide", "Whitening costs"]]]);
    const planned = withAngles(slots, 2, angles, intent, {}, from);
    expect(planned.map((item) => item.title)).toEqual(["Whitening: a guide", "dental implants", "Whitening costs"]);
  });
});
