import { describe, expect, it } from "vitest";

import { isQualityV2, qualityRollout } from "./switch";

const site = (id: string, createdAt?: string) => ({ id, createdAt: createdAt ? new Date(createdAt) : null });

describe("quality v2 switch", () => {
  it("is off when unset, or on with an empty list", () => {
    expect(isQualityV2(site("a"), {})).toBe(false);
    expect(isQualityV2(site("a"), { QUALITY_V2: "on" })).toBe(false);
    expect(qualityRollout({ QUALITY_V2: "on", QUALITY_V2_WEBSITE_IDS: " , " }).on).toBe(false);
  });

  it("takes listed websites only", () => {
    const env = { QUALITY_V2: "on", QUALITY_V2_WEBSITE_IDS: "a, b" };
    expect(isQualityV2(site("a"), env)).toBe(true);
    expect(isQualityV2(site("c"), env)).toBe(false);
    expect(isQualityV2(site("a"), { ...env, QUALITY_V2: "off" })).toBe(false);
  });

  it("with * and a start date, takes only websites created since then", () => {
    const env = { QUALITY_V2: "on", QUALITY_V2_WEBSITE_IDS: "*", QUALITY_V2_SINCE: "2026-12-15" };
    expect(isQualityV2(site("new", "2026-12-16"), env)).toBe(true);
    expect(isQualityV2(site("old", "2026-11-01"), env)).toBe(false);
    expect(isQualityV2(site("unknown"), env)).toBe(false);
    expect(isQualityV2(site("any", "2020-01-01"), { QUALITY_V2: "on", QUALITY_V2_WEBSITE_IDS: "*" })).toBe(true);
  });
});
