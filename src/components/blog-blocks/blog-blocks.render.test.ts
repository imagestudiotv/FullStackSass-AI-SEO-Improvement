import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { BlogPost } from "@/lib/blog/shared";
import { BLOG_CONTACT, BLOG_CONTACT_COPY, TOOL_BANNER_COPY } from "@/lib/i18n/blog-page-blocks";
import { LOCALES } from "@/lib/i18n/config";
import { TLDR_LABELS } from "@/lib/blog/tldr";

/**
 * A blog post's 2026-12-02 blocks in place (Daniel's ticket points 3-5,
 * shot1): the tool banner right after the short answer, the TL;DR right
 * after it (none at all without points), the contents after those, and the
 * contact box after the FAQ and the sources - in the post's language.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("@/components/post-cover", () => ({ PostCover: () => null }));

import { BlogArticle } from "@/components/blog-article";

const post = (fields: Partial<BlogPost> = {}): BlogPost => ({
  slug: "local-seo-for-plumbers",
  title: "Local SEO for Plumbers",
  description: "How plumbers get found.",
  category: "Guides",
  categorySlug: "guides",
  publishedAt: "2026-12-01",
  author: "RepGet team",
  readingMinutes: 5,
  shortAnswer: "Start with your Google Business Profile.",
  tldr: ["Fix the profile first.", "Add area pages.", "Ask for reviews."],
  body: "<h2>One</h2><p>a</p><h2>Two</h2><p>b</p><h2>Three</h2><p>c</p>",
  faqs: [{ question: "How long does it take?", answer: "<p>A few months.</p>" }],
  sources: [{ label: "Google", url: "https://support.google.com/business" }],
  locale: "en",
  ...fields,
});

const render = (value: BlogPost) => renderToStaticMarkup(createElement(BlogArticle, { post: value }));
const at = (html: string, needle: string) => {
  const index = html.indexOf(needle);
  expect(index, needle).toBeGreaterThanOrEqual(0);
  return index;
};

describe("the blocks of a blog post", () => {
  it("in order: short answer, banner, TL;DR, contents ... FAQ, sources, contact", () => {
    const html = render(post());
    const order = [
      at(html, "Start with your Google Business Profile."),
      at(html, TOOL_BANNER_COPY.en.audit.title),
      at(html, ">TL;DR<"),
      at(html, "Fix the profile first."),
      at(html, "In this article"),
      at(html, "How long does it take?"),
      at(html, ">Google</a>"),
      at(html, BLOG_CONTACT_COPY.en.title.replace("’", "’")),
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The audit, free, from the English page.
    expect(html).toContain('href="/audit"');
    expect(html).toContain("Free · No signup");
    // The contact box: the one address, the reply time, the contact page.
    expect(html).toContain(`href="mailto:${BLOG_CONTACT.email}"`);
    expect(html).toContain(BLOG_CONTACT.replyTime.en);
    expect(html).toContain('href="/contact"');
    // Our own pictures, never inline data.
    expect(html).toContain('src="/images/repget-mark.png"');
    expect(html).toContain('src="/images/repget-logo.png"');
    expect(html).not.toContain("data:image");
  });

  it("shows no TL;DR box for a post without one", () => {
    for (const tldr of [undefined, [], ["  "]]) {
      const html = render(post({ tldr }));
      expect(html).not.toContain(">TL;DR<");
      // The banner is still there.
      expect(html).toContain(TOOL_BANNER_COPY.en.audit.action);
    }
  });

  it("shows the RepGet Network, not the AI Crawler Checker, on an AI-search post (2026-12-08)", () => {
    const html = render(post({ title: "AI Citations vs Backlinks", slug: "ai-citations-vs-backlinks" }));
    expect(html).toContain(TOOL_BANNER_COPY.en.network.title);
    expect(html).toContain(TOOL_BANNER_COPY.en.network.action);
    expect(html).toContain('href="/network"');
    expect(html).toContain('data-variant="network"');
    expect(html).not.toContain("ai-crawler-checker");
    expect(html).not.toContain("Can AI crawlers read your site?");
    // The same graphic as the audit's.
    expect(html).toContain('src="/images/repget-mark.png"');
    expect(html).toContain(">repget.com<");
  });

  it.each(LOCALES.filter((locale) => locale !== "en"))("%s: the Network banner in the post's language, to its Network page", (locale) => {
    const html = render(post({ locale, title: "AI Citations vs Backlinks", slug: "ai-citations-vs-backlinks" }));
    expect(html).toContain(TOOL_BANNER_COPY[locale].network.action);
    expect(html).toContain(`href="/${locale}/network"`);
  });

  it.each(LOCALES.filter((locale) => locale !== "en"))("%s: in the post's language, leading to its pages", (locale) => {
    const html = render(post({ locale }));
    expect(html).toContain(TOOL_BANNER_COPY[locale].audit.action);
    expect(html).toContain(`href="/${locale}/audit"`);
    expect(html).toContain(TLDR_LABELS[locale]);
    expect(html).toContain(BLOG_CONTACT.replyTime[locale]);
    expect(html).toContain(`href="/${locale}/contact"`);
  });
});

describe("a YouTube video in a post (2026-12-08)", () => {
  const ID = "dQw4w9WgXcQ";
  it("is a click-to-load player: thumbnail and a named play button, no iframe until pressed", () => {
    const html = render(post({ body: `<h2>One</h2><p>a</p><p><a href="https://www.youtube.com/watch?v=${ID}">Our tour</a></p><p>b</p>`, locale: "it" }));
    expect(html).toContain(`src="https://i.ytimg.com/vi/${ID}/hqdefault.jpg"`);
    expect(html).toContain('aria-label="Riproduci il video: Our tour"');
    expect(html).toMatch(/<button[^>]*type="button"/);
    expect(html).toContain("aspect-video");
    expect(html).not.toContain("<iframe");
    expect(html).not.toContain(`href="https://www.youtube.com/watch?v=${ID}"`);
    // The text around it stays.
    expect(at(html, ">a</p>")).toBeLessThan(at(html, "i.ytimg.com"));
    expect(at(html, "i.ytimg.com")).toBeLessThan(at(html, ">b</p>"));
  });
});
