import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { BlogPost } from "@/lib/blog/shared";

/** "N views" beside "7 min read" on a post (client, 22 Dec 2026): hidden while 0, compact, in the post's language. */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/components/post-cover", () => ({ PostCover: () => null }));

import { BlogArticle } from "./blog-article";

const post = (locale: "en" | "it") =>
  ({ publishedAt: "2026-12-18", author: "Jane Doe", readingMinutes: 7, body: "<p>Text.</p>", description: "d", slug: "a-post", title: "A post", category: "Guides", categoryLabel: "Guides", categorySlug: "guides", locale }) as BlogPost;
const render = (views: number | undefined, locale: "en" | "it" = "en") => renderToStaticMarkup(createElement(BlogArticle, { post: post(locale), views }));

describe("a post's views", () => {
  it("are shown right after the reading time", () => {
    const html = render(1234);
    expect(html).toContain("1.2K views");
    expect(html.indexOf("7 min read")).toBeLessThan(html.indexOf("1.2K views"));
  });

  it("are hidden while 0, and in the admin preview", () => {
    expect(render(0)).not.toContain("data-views");
    expect(render(undefined)).not.toContain("data-views");
  });

  it("follow the post's language", () => {
    expect(render(1, "it")).toContain("1 visualizzazione");
    expect(render(12, "it")).toContain("12 visualizzazioni");
  });
});
