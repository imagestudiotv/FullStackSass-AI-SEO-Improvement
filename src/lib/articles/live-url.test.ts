import { describe, expect, it } from "vitest";

import { liveArticleUrl } from "./live-url";

describe("the link beside Published", () => {
  it("is the address the website gave for a published article", () => {
    expect(liveArticleUrl("published", "https://shop.test/blog/first-post/")).toBe("https://shop.test/blog/first-post/");
    expect(liveArticleUrl("published", "http://shop.test/?p=12")).toBe("http://shop.test/?p=12");
  });

  it("is nothing for an article that is not published, or without a real address", () => {
    for (const status of ["draft", "generating", "failed", "ready"]) expect(liveArticleUrl(status, "https://shop.test/post/")).toBeNull();
    for (const url of [null, undefined, "", "/blog/first-post", "javascript:alert(1)", "https://shop.test/?p=12&preview=true", "https://shop.test/wp-admin/post.php?post=12&action=edit"]) {
      expect(liveArticleUrl("published", url), String(url)).toBeNull();
    }
  });
});
