import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublishedStatus } from "./article-status";

describe("Published in the admin", () => {
  it("opens the live article in a new tab", () => {
    const html = renderToStaticMarkup(createElement(PublishedStatus, { liveUrl: "https://shop.test/blog/first-post/" }));
    expect(html).toMatch(/^<a href="https:\/\/shop\.test\/blog\/first-post\/" target="_blank" rel="noopener noreferrer"/);
    expect(html).toContain("Published");
    expect(html).toContain("opens in a new tab");
  });

  it("says the link is not available when the address is not known", () => {
    const html = renderToStaticMarkup(createElement(PublishedStatus, { liveUrl: null }));
    expect(html).not.toContain("<a ");
    expect(html).toContain("Published");
    expect(html).toContain("Link not available");
  });
});
