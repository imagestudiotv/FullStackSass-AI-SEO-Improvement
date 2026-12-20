import { describe, expect, it } from "vitest";

import { titleFromUrl } from "./links";

describe("a first title for a link", () => {
  it("reads the words of an address", () => {
    expect(titleFromUrl("https://www.example.com/news/ten-breads-for-winter.html")).toBe("Ten breads for winter");
    expect(titleFromUrl("https://example.com/bakery")).toBe("Bakery");
    expect(titleFromUrl("https://www.example.com/")).toBe("example.com");
  });

  it("shows the address when its last part is an id", () => {
    expect(titleFromUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("youtu.be/dQw4w9WgXcQ");
    expect(titleFromUrl("https://www.instagram.com/reel/abc123/")).toBe("instagram.com/reel/abc123");
  });
});
