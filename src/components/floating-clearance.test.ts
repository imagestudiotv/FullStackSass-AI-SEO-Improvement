import { describe, expect, it } from "vitest";

import { floatClearance } from "./floating-clearance";

/** Room under the page for what floats over its bottom right (tester, 2026-12-15). */
describe("the page's room under its last line", () => {
  it("is the highest floating part's reach plus a gap", () => {
    // The Set up badge reaching 152px up, the reminder stacked above it to 318px.
    expect(floatClearance([152, 318])).toBe(334);
    expect(floatClearance([152.4], 10)).toBe(163);
  });

  it("is none when nothing floats, or nothing could be measured", () => {
    expect(floatClearance([])).toBe(0);
    expect(floatClearance([0, Number.NaN, -5])).toBe(0);
  });
});
