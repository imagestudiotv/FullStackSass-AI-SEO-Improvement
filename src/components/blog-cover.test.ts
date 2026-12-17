import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BlogCover } from "./blog-cover";

const cover = (url: string) =>
  renderToStaticMarkup(createElement(BlogCover, { post: { slug: "a", title: "A", category: "Guides", featuredImage: { url, alt: "A desk" } }, sizes: "100vw" }));

describe("a post's picture", () => {
  it("from the blog's own storage is served in the sizes the page needs", () => {
    expect(cover("https://x.supabase.co/storage/v1/object/public/article-images/blog/posts/a.webp")).toContain("/_next/image?url=");
  });
  it("from anywhere else (an article read before it is posted) is drawn as it is", () => {
    const html = cover("https://x.supabase.co/storage/v1/object/public/article-images/site/article.webp");
    expect(html).not.toContain("/_next/image");
    expect(html).toContain('src="https://x.supabase.co/storage/v1/object/public/article-images/site/article.webp"');
  });
});
