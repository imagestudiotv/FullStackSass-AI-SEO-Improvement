import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => createElement("a", { href, className }, children),
}));

import { LOCALES, localePath } from "@/lib/i18n/config";
import { ABOUT_COPY } from "@/lib/marketing/about/copy";
import { CASE_STUDY_PATH, IMAGE_STUDIO } from "@/lib/marketing/case-study-image-studio";

import { AboutPageContent } from "./about-page";
import AboutPage, { metadata } from "./page";
import LocalisedAboutPage, { generateMetadata } from "@/app/(localized)/[locale]/(pages)/about/page";

/**
 * /about (client's design, repget-about-redesign-v3.html, 2026-12-04): every
 * section of the design in every language, the case study's own figures, and
 * the page's metadata and hreflang kept.
 */

const render = (locale: (typeof LOCALES)[number]) => renderToStaticMarkup(createElement(AboutPageContent, { locale }));

/** Every string in a copy tree. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === "object") return Object.values(value).flatMap(strings);
  return [];
}

describe.each(LOCALES)("/about in %s", (locale) => {
  const html = render(locale);
  const t = ABOUT_COPY[locale];

  it("has every section of the design, in order, with one h1", () => {
    const order = ["about-title", "about-mission", "about-platform", "about-values", "about-founder", "about-proof", "about-audience", "about-cta"].map((id) => html.indexOf(`id="${id}"`));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('id="our-story"');
    expect(html.match(/<article/g)).toHaveLength(t.platform.features.length + t.values.items.length + t.audience.cards.length);
  });

  it("shows its copy, every string of it except the screen-reader label", () => {
    const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");
    for (const text of strings(t)) {
      if (text === t.metaTitle || text === t.metaDescription) continue;
      expect(html, text).toContain(escape(text));
    }
  });

  it("states the case study's own figures, never typed again", () => {
    expect(html).toContain(`<strong>${IMAGE_STUDIO.dayOne.keywords}</strong>`);
    expect(html).toContain(`<strong>${IMAGE_STUDIO.writtenArticles}</strong>`);
    expect(html).toContain(`href="${localePath(locale, CASE_STUDY_PATH)}"`);
  });

  it("links within the site in the page's language", () => {
    expect(html).toContain(`href="${localePath(locale, "/features")}"`);
    expect(html).toContain(`href="${localePath(locale, "/contact")}"`);
    expect(html).toContain(`href="${localePath(locale, "/sign-up")}"`);
    expect(html).toContain(`href="${localePath(locale, "/network")}"`);
    expect(html).toContain(`href="${localePath(locale, "/network/explore")}"`);
    expect(html).not.toMatch(/href="https?:\/\/(www\.)?repget\.com/);
    expect(html).toContain('src="/images/home/founder-dumitru-culiuc.webp"');
    expect(html).toContain("Dumitru Culiuc");
  });
});

describe("the about page's routes", () => {
  it("keeps the English metadata, canonical and hreflang", () => {
    expect(metadata.title).toEqual({ absolute: "About RepGet | Great businesses deserve to be discovered" });
    expect(metadata.description).toBe(ABOUT_COPY.en.metaDescription);
    expect(metadata.alternates.canonical).toBe("/about");
    expect(Object.keys(metadata.alternates.languages ?? {})).toEqual(expect.arrayContaining([...LOCALES, "x-default"]));
    expect(renderToStaticMarkup(AboutPage())).toContain(ABOUT_COPY.en.hero.title);
  });

  it.each(LOCALES.filter((locale) => locale !== "en"))("serves /%s/about with its own words", async (locale) => {
    const meta = await generateMetadata({ params: Promise.resolve({ locale }) } as never);
    expect(meta).toMatchObject({ title: { absolute: ABOUT_COPY[locale].metaTitle }, description: ABOUT_COPY[locale].metaDescription });
    const page = await LocalisedAboutPage({ params: Promise.resolve({ locale }) } as never);
    expect(renderToStaticMarkup(page)).toContain(ABOUT_COPY[locale].hero.titleEm);
  });
});
