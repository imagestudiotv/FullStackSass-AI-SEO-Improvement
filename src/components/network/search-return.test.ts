import { describe, expect, it } from "vitest";

import { leaveSearch, takeSearchReturn } from "./search-return";

describe("Back to search", () => {
  it("is offered once, to the profile opened from the results", () => {
    leaveSearch("/it/network/search?q=lantern", "/it/@brightframe?tab=services");
    expect(takeSearchReturn("/it/%40brightframe")).toBe("/it/network/search?q=lantern");
    expect(takeSearchReturn("/it/@brightframe")).toBeNull();
  });

  it("is not offered to another profile, nor after another kind of result", () => {
    leaveSearch("/network/search", "/@brightframe");
    expect(takeSearchReturn("/@hotel-nord")).toBeNull();
    leaveSearch("/network/search", "/@brightframe");
    leaveSearch("/network/search", "/network/post/1");
    expect(takeSearchReturn("/@brightframe")).toBeNull();
  });
});
