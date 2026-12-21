import { describe, expect, it } from "vitest";

import { instagramCode, titleFromUrl, urlKey } from "./links";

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

describe("the Instagram post a link opens", () => {
  it("reads the post code of every way a post is linked", () => {
    for (const link of [
      "https://www.instagram.com/p/C9xYz_12-a/",
      "https://instagram.com/reel/C9xYz_12-a",
      "https://www.instagram.com/reels/C9xYz_12-a/?igsh=MWQ1",
      "https://m.instagram.com/tv/C9xYz_12-a/",
      "https://www.instagram.com/hora.ro/p/C9xYz_12-a/",
      "https://www.instagram.com/hora.ro/reel/C9xYz_12-a/?utm_source=ig_web",
    ]) {
      expect(instagramCode(link)).toBe("C9xYz_12-a");
    }
  });

  it("is null for a profile, a story, another website or no link", () => {
    for (const link of ["https://www.instagram.com/hora.ro/", "https://www.instagram.com/stories/hora.ro/3500000000/", "https://example.com/p/C9xYz_12-a/", "https://www.instagram.com/a/b/p/C9xYz_12-a/", "", null]) {
      expect(instagramCode(link)).toBeNull();
    }
  });

  it("makes one link of a post's addresses, so it is added once", () => {
    expect(urlKey("https://www.instagram.com/hora.ro/reel/C9xYz_12-a/?igsh=MWQ1")).toBe("instagram.com/p/C9xYz_12-a");
    expect(urlKey("https://instagram.com/p/C9xYz_12-a")).toBe("instagram.com/p/C9xYz_12-a");
  });
});
