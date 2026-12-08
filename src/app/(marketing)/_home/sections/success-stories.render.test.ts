import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES, localePath, type Locale } from "@/lib/i18n/config";
import { copilotStoriesCopy } from "@/lib/i18n/home/copilot-stories";
import type { ImageStudioCardData } from "@/lib/success-stories/image-studio-read";

/**
 * "Growth worth documenting." (client, 2026-12-08, step-34 design): two
 * cards - Image Studio with the figures and note edited in Admin (passed in
 * from getImageStudioCard), and Dumitru Culiuc's website launch - in the
 * visitor's language, with "All success stories".
 */

vi.mock("next/link", () => ({
  // prefetch is next/link's own prop, not an attribute.
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "prefetch")) }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt, width, height, loading }: { src: string; alt: string; width?: number; height?: number; loading?: "lazy" | "eager" }) =>
    createElement("img", { src, alt, width, height, loading }),
}));

import { SuccessStories } from "./success-stories";
import type { HomeCustomerStory } from "./customer-stories";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");

/** Distinctive figures, so the test proves they come from the passed data, not the code. */
const studio = (locale: Locale): ImageStudioCardData => ({
  figures: [
    { value: "777", label: `Fixture keywords ${locale}` },
    { value: "≈ 42", label: `Fixture clicks ${locale}` },
  ],
  note: `Fixture note, ${locale}.`,
  href: localePath(locale, "/success-stories/image-studio"),
  updatedOn: "2026-12-01",
});

function render(locale: Locale, stories: HomeCustomerStory[] = []) {
  const href = (path: string) => (locale === "en" ? path : localePath(locale, path));
  return renderToStaticMarkup(createElement(SuccessStories, { locale, href, imageStudio: studio(locale), stories }));
}

describe("success stories on the homepage", () => {
  it.each(LOCALES)("%s: two cards, the heading and All success stories, in the visitor's language", (locale) => {
    const t = copilotStoriesCopy(locale).stories;
    const html = render(locale);
    expect(html).toMatch(/^<section id="repget-customer-stories"[^>]*aria-labelledby="repget-stories-heading"/);
    expect(html).toContain(`<h2 id="repget-stories-heading">${esc(t.title)}</h2>`);
    expect(html.match(/<article/g)).toHaveLength(2);
    for (const text of [t.eyebrow, t.sub, t.studio.tag, t.studio.title, t.studio.cta, t.dumitru.tag, t.dumitru.title, t.dumitru.cta]) expect(html).toContain(esc(text));
    const all = locale === "en" ? "/success-stories" : `/${locale}/success-stories`;
    expect(html).toMatch(new RegExp(`<a [^>]*href="${all}"[^>]*>${esc(t.allStories)}`));
    expect(html).toContain(`alt="${esc(t.studio.logoAlt)}"`);
    expect(html).toContain("Dumitru Culiuc");
  });

  it.each(LOCALES)("%s: Image Studio's figures and note are the ones passed in (Admin), and its link is the card's", (locale) => {
    const html = render(locale);
    expect(html).toContain("<b>777</b>");
    expect(html).toContain(`<small>Fixture keywords ${locale}</small>`);
    expect(html).toContain("<b>≈ 42</b>");
    expect(html).toContain(`Fixture note, ${locale}.`);
    expect(html).toContain(`href="${localePath(locale, "/success-stories/image-studio")}"`);
    // None of the design's own October figures in code.
    for (const figure of ["<b>291</b>", "<b>16</b>", "≈71"]) expect(html).not.toContain(figure);
  });

  it("leaves out an empty note and the figures row without figures", () => {
    const html = renderToStaticMarkup(
      createElement(SuccessStories, {
        locale: "en",
        href: (path: string) => path,
        imageStudio: { figures: [], note: "", href: "/success-stories/image-studio", updatedOn: "2026-10-31" },
      }),
    );
    expect(html).not.toMatch(/case-stats/);
    expect(html.match(/<small>/g)).toHaveLength(1); // only Dumitru's website line
  });

  it("takes Dumitru's card to his published story, or the success stories page without one", () => {
    const story: HomeCustomerStory = {
      id: "story:dc",
      title: "A launch",
      description: "",
      name: " dumitru  CULIUC ",
      logoUrl: null,
      href: "/success-stories/dumitru-culiuc",
      label: null,
    };
    expect(render("en", [story])).toContain('href="/success-stories/dumitru-culiuc"');
    const without = render("it");
    expect(without).not.toContain("dumitru-culiuc\"");
    expect(without.match(/href="\/it\/success-stories"/g)).toHaveLength(2);
  });

  it("renders only the visitor's language", () => {
    const english = copilotStoriesCopy("en").stories;
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      const html = render(locale);
      for (const text of [english.title, english.studio.title, english.dumitru.cta]) expect(html).not.toContain(esc(text));
    }
  });
});
