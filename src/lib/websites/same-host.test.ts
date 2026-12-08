import { describe, expect, it } from "vitest";

import { sameHost } from "./same-host";

describe("the same website, however it was typed", () => {
  it("ignores the scheme, www., a path and case", () => {
    expect(sameHost("https://www.ImageStudio.com/about", "imagestudio.com")).toBe(true);
    expect(sameHost("imagestudio.com/", "http://imagestudio.com")).toBe(true);
  });

  it("tells different websites apart, and an empty address from any", () => {
    expect(sameHost("imagestudio.com", "imagestudio.it")).toBe(false);
    expect(sameHost("shop.imagestudio.com", "imagestudio.com")).toBe(false);
    expect(sameHost("", "")).toBe(false);
  });
});
