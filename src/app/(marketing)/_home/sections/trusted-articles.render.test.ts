import { existsSync } from "node:fs";
import path from "node:path";

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { explorePath, profilePath } from "@/lib/club/links";
import { LOCALES } from "@/lib/i18n/config";
import { articleShowcaseCopy } from "@/lib/i18n/home/article-showcase";
import { trustedCopy, trustedTitle } from "@/lib/i18n/home/trusted";
import { SHOWN_ARTICLES, showcaseArticles } from "@/lib/marketing/article-showcase";

/** The homepage's two sections of 2026-12-19: the businesses on the Network, and three published articles. */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest, prefetch: undefined }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt, loading, sizes }: { src: string; alt: string; loading?: "lazy"; sizes?: string }) => createElement("img", { src, alt, loading, sizes }),
}));

import { ArticleShowcase } from "./article-showcase";
import { Trusted } from "./trusted";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");
const logos = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `id-${i}`, handle: `shop-${i}`, name: `Shop ${i}`, logoUrl: `https://shop-${i}.example/logo.png` }));

describe("Already trusted by", () => {
  const render = (locale: (typeof LOCALES)[number], count: number | null, n: number) => renderToStaticMarkup(createElement(Trusted, { locale, trusted: { count, logos: logos(n) } }));

  it.each(LOCALES)("%s: the real number, each logo to its profile, and the link to the Network", (locale) => {
    const html = render(locale, 1234, 5);
    expect(html).toContain(esc(trustedTitle(locale, 1234)));
    expect(html).toContain(new Intl.NumberFormat(locale).format(1234));
    expect(html).toContain(`href="${profilePath(locale, "shop-4")}"`);
    expect(html).toContain(`href="${explorePath(locale)}"`);
    expect(html).toContain("Shop 4</span>");
    expect(html).not.toContain("{n}");
  });

  it("with fewer than four logos shows the number and the link, no row", () => {
    const html = render("en", 87, 3);
    expect(html).toContain("Already trusted by 87 businesses registered on RepGet Network");
    expect(html).toContain("/network/explore");
    expect(html).not.toContain("<img");
  });

  it("without a number never says 0, and without a row either says nothing at all", () => {
    expect(render("en", null, 4)).toContain("Already trusted by businesses registered on RepGet Network");
    expect(render("en", null, 4)).not.toMatch(/by 0|null/);
    expect(render("en", null, 2)).toBe("");
  });

  it("draws a long row twice for the loop, the copy neither read nor reachable", () => {
    expect(render("en", 87, 7).match(/<ul/g)).toHaveLength(1);
    const html = render("en", 87, 8);
    expect(html.match(/<ul/g)).toHaveLength(2);
    const copy = html.slice(html.lastIndexOf("<ul"));
    expect(copy).toMatch(/^<ul[^>]*aria-hidden="true"/);
    expect(copy.match(/tabindex="-1"/g)).toHaveLength(8);
    expect(html).toContain("Pause logo animation");
  });

  it("uses Romanian's two plural forms, and no number for a single business", () => {
    expect(trustedTitle("ro", 19)).toContain("19 companii");
    expect(trustedTitle("ro", 119)).toContain("119 companii");
    expect(trustedTitle("ro", 120)).toContain("120 de companii");
    expect(trustedTitle("en", 1)).toBe(trustedCopy("en").titleWithoutNumber);
  });
});

describe("Written in your voice. Built for search.", () => {
  it.each(LOCALES)("%s: every article with its facts, the first one open, its own words marked with its language", (locale) => {
    const html = renderToStaticMarkup(createElement(ArticleShowcase, { locale }));
    const t = articleShowcaseCopy(locale);
    expect(html).toContain(esc(t.titleAccent));
    expect(html).toContain(esc(t.intro[2]));
    expect(html).not.toMatch(/\{n\}|undefined/);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/hidden=""/g)).toHaveLength(SHOWN_ARTICLES.length - 1);
    for (const article of showcaseArticles()) {
      const panel = html.slice(html.indexOf(`<div id="repget-example-${article.id}"`));
      expect(html).toContain(`aria-controls="repget-example-${article.id}"`);
      expect(panel).toContain(`<h3 lang="${article.lang}">${esc(article.title)}</h3>`);
      expect(panel).toContain(`<a href="${article.href}" target="_blank" rel="noopener">${esc(t.read)}`);
      expect(panel).toContain(`<b>${article.tables}</b>`);
      expect(panel).toContain(`<b>${article.faqs}</b>`);
      expect(t.examples[article.id].checks).toHaveLength(4);
    }
  });

  it("is the design's English, word for word", () => {
    const html = renderToStaticMarkup(createElement(ArticleShowcase, { locale: "en" }));
    for (const words of ["Published with RepGet", "Written in your voice.", "Built for search.", "Explore three published articles and see how each brand answers a question its customers ask.", "Two example weddings", "Vendor questions"])
      expect(html).toContain(words);
  });

  it("one business taken off takes its tab, its panel and the word “three” with it; none left, no section", () => {
    const html = renderToStaticMarkup(createElement(ArticleShowcase, { locale: "en", articles: showcaseArticles(["image-studio", "pyrexx-ai"]) }));
    expect(html).toContain("Explore two published articles");
    expect(html).not.toContain("AlexaMedia");
    expect(renderToStaticMarkup(createElement(ArticleShowcase, { locale: "en", articles: [] }))).toBe("");
  });

  it("has its pictures in public/, loaded late", () => {
    const html = renderToStaticMarkup(createElement(ArticleShowcase, { locale: "en" }));
    const pictures = [...html.matchAll(/<img src="([^"]+)"[^>]*>/g)];
    expect(pictures.length).toBeGreaterThan(0);
    for (const [tag, src] of pictures) {
      expect(existsSync(path.join(process.cwd(), "public", src)), src).toBe(true);
      expect(tag).toContain('loading="lazy"');
    }
  });
});
