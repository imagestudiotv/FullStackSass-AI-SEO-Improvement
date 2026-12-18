import * as cheerio from "cheerio";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/*
  A "Made with RepGet" post on the blog's page (client, 18 Dec 2026): the
  article as the customer gets it, banners included, with the blog's Short
  answer and TL;DR boxes, and nothing shown twice. A made-up business.
*/

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }) }));
vi.mock("@/components/post-cover", () => ({ PostCover: () => null }));

import { BlogArticle } from "@/components/blog-article";
import { bannerHtml, BANNER_SELECTOR, type BannerContent } from "@/lib/articles/blocks/banner-html";
import { placeBanners } from "@/lib/articles/blocks/banner";

import { articleAsPost } from "./convert";

const content = (kind: "header" | "footer"): BannerContent => ({
  kind,
  brand: { name: "Brightframe Studio", color: "#c2410c", logo: null },
  language: "English",
  headline: kind === "footer" ? "Planning your wedding film?" : null,
  line: kind === "footer" ? "Talk to Brightframe Studio about your day." : "Brightframe Studio films weddings across Lisbon.",
  buttonText: "Visit Brightframe Studio",
  buttonUrl: "https://brightframe.example/",
});

const INTRO = "A wedding film keeps the day as it was. This guide shows how to choose one.";
const article = placeBanners(
  [
    `<p>${INTRO}</p>`,
    '<h2 id="article-tldr">TL;DR</h2><ul><li>Book early.</li><li>Ask for a full film.</li></ul>',
    '<h2 id="what-to-ask">What to ask</h2><p>Ask how long the film is.</p>',
    '<h2 id="prices">Prices</h2><p>Compare what is included.</p>',
    '<h2 id="faq">FAQ</h2><h3>How long?</h3><p>Weeks.</p>',
  ].join(""),
  { header: bannerHtml(content("header")), footer: bannerHtml(content("footer")) },
);

describe("a Made with RepGet post on the blog's page", () => {
  const made = articleAsPost(article);
  const page = renderToStaticMarkup(
    createElement(BlogArticle, {
      post: {
        slug: "wedding-films", title: "Wedding films", description: "", category: "Made with RepGet", categorySlug: "made-with-repget",
        publishedAt: "2026-12-18", author: "RepGet team", readingMinutes: 3, shortAnswer: made.shortAnswer, tldr: made.tldr, body: made.bodyHtml, locale: "en",
      },
    }),
  );
  const count = (needle: string) => page.split(needle).length - 1;

  it("draws both banners exactly as the article stores them, with their own styles and links", () => {
    const $ = cheerio.load(made.bodyHtml, null, false);
    const banners = $(BANNER_SELECTOR).toArray().map((banner) => $.html(banner));
    expect(banners).toHaveLength(2);
    for (const banner of banners) {
      expect(banner).toMatch(/style="[^"]*background-color/);
      expect(page).toContain(banner);
    }
    expect(count('href="https://brightframe.example/"')).toBe(2);
  });

  it("shows the intro in the Short answer box and the TL;DR in its box, each once", () => {
    expect(count(INTRO)).toBe(1);
    expect(page.indexOf("Short answer")).toBeLessThan(page.indexOf(INTRO));
    expect(count("Book early.")).toBe(1);
    expect(page).not.toContain('id="article-tldr"');
  });
});
