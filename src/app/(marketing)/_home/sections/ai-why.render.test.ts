import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES, localePath, type Locale } from "@/lib/i18n/config";
import { aiWhyCopy } from "@/lib/i18n/home/ai-why";
import { scrollProgress } from "../scroll-progress";

/**
 * The step-34 homepage's AI Visibility ("Don't just rank. Get
 * recommended.") and "Why choose RepGet?" sections (client, 2026-12-08):
 * in the visitor's language, the three assistants named, their links to the
 * tools on /features, and the drawings as single labelled pictures.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => {
    delete rest.prefetch;
    return createElement("a", { href, ...rest }, children);
  },
}));

import { AiVisibility } from "./ai-visibility";
import { WhyChoose } from "./why-choose";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");
const text = (html: string) => html.replace(/<[^>]*>/g, " ");

function render(component: typeof AiVisibility, locale: Locale) {
  const href = (path: string) => (locale === "en" ? path : localePath(locale, path));
  return renderToStaticMarkup(createElement(component, { locale, href }));
}

describe("AI Visibility on the homepage", () => {
  it.each(LOCALES)("%s: one h2 with the two lines, the copy and the link to the tool on /features", (locale) => {
    const html = render(AiVisibility, locale);
    const t = aiWhyCopy(locale).ai;
    expect(html).toMatch(/^<section [^>]*id="ai-visibility-showcase"[^>]*aria-labelledby="rg-ai-title"/);
    expect(html.match(/<h2 /g)).toHaveLength(1);
    expect(html).toContain(`<h2 id="rg-ai-title">${esc(t.title)} <span>${esc(t.titleAccent)}</span></h2>`);
    for (const line of [t.kicker, ...t.body, t.mentioned, t.example]) expect(html).toContain(esc(line));
    const features = locale === "en" ? "/features" : `/${locale}/features`;
    expect(html).toMatch(new RegExp(`<a [^>]*href="${features}#ai-visibility"[^>]*>${esc(t.more)}`));
  });

  it.each(LOCALES)("%s: names ChatGPT, Gemini and Claude - and never Perplexity", (locale) => {
    const html = render(AiVisibility, locale);
    for (const name of ["ChatGPT", "Gemini", "Claude"]) {
      expect(text(html)).toContain(name);
      expect(aiWhyCopy(locale).ai.artLabel).toContain(name);
    }
    expect(html).not.toContain("Perplexity");
  });

  it("is one labelled picture, posed in the middle until the page scrolls", () => {
    const html = render(AiVisibility, "en");
    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(html).toContain(`aria-label="${esc(aiWhyCopy("en").ai.artLabel)}"`);
    expect(html).toMatch(/role="img"[^>]*style="--p:0.5"/);
  });
});

describe("Why choose RepGet? on the homepage", () => {
  it.each(LOCALES)("%s: the title as h2, the content automation copy as h3, and the link to articles on /features", (locale) => {
    const html = render(WhyChoose, locale);
    const t = aiWhyCopy(locale).why;
    expect(html).toMatch(/^<section [^>]*id="why-choose-repget"[^>]*aria-labelledby="rg-why-title"/);
    expect(html).toContain(`id="rg-why-title">${esc(t.title)}</h2>`);
    expect(html).toContain(`<h3>${esc(t.heading)} <span>${esc(t.headingAccent)}</span></h3>`);
    for (const line of [t.kicker, ...t.body]) expect(html).toContain(esc(line));
    const features = locale === "en" ? "/features" : `/${locale}/features`;
    expect(html).toMatch(new RegExp(`<a [^>]*href="${features}#articles"[^>]*>${esc(t.more)}`));
    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(html).toContain(`aria-label="${esc(t.artLabel)}"`);
  });
});

describe("both sections", () => {
  it("render only the visitor's language", () => {
    const en = aiWhyCopy("en");
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      const html = render(AiVisibility, locale) + render(WhyChoose, locale);
      for (const english of [en.ai.titleAccent, en.ai.body[0], en.ai.more, en.why.body[0], en.why.more]) expect(html).not.toContain(esc(english));
    }
  });

  it("every language has every line", () => {
    for (const locale of LOCALES) {
      const t = aiWhyCopy(locale);
      for (const value of [...Object.values(t.ai), ...Object.values(t.why)].flat()) expect(String(value).trim()).not.toBe("");
    }
  });
});

describe("scrollProgress", () => {
  it("is 0 when the drawing's top is at the window's bottom, 1 when its bottom is at the top, clamped", () => {
    expect(scrollProgress(800, 400, 800)).toBe(0);
    expect(scrollProgress(-400, 400, 800)).toBe(1);
    expect(scrollProgress(200, 400, 800)).toBe(0.5);
    expect(scrollProgress(2000, 400, 800)).toBe(0);
    expect(scrollProgress(-2000, 400, 800)).toBe(1);
  });
});
