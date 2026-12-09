import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LOCALES, localePath } from "@/lib/i18n/config";
import { siteFrameWords } from "@/lib/i18n/frame/site-frame";

import { FinalCta } from "./final-cta";

/**
 * The closing band (client, 2026-12-08, point 21): the simpler design - a
 * kicker, the headline, one line and "Start free" to sign-up.
 */

type Locale = (typeof LOCALES)[number];

const render = (locale: Locale) => renderToStaticMarkup(createElement(FinalCta, { locale, href: (path: string) => localePath(locale, path) }));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");

describe("the closing band", () => {
  it("has the design's English words", () => {
    const html = render("en");
    expect(html).toContain(">Start your next chapter<");
    expect(html).toContain('<h2 id="repget-final-title">Your next customer is looking.</h2>');
    expect(html).toContain(">Give them more ways to find you. Start building your growth workspace today.<");
    expect(html).toMatch(/<a class="[^"]*" href="\/sign-up">Start free<svg/);
  });

  it.each(LOCALES)("%s: is translated, keeps its anchor and is the only way out: sign-up", (locale) => {
    const t = siteFrameWords(locale).finalCta;
    const html = render(locale);
    expect(html).toContain('id="repget-final-cta"');
    expect(html).toContain('aria-labelledby="repget-final-title"');
    for (const text of [t.kicker, t.title, t.body, t.button]) expect(html).toContain(esc(text));
    expect([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(["/sign-up"]);
    // No form, field or tabs any more.
    expect(html).not.toMatch(/<form|<input|role="tab"/);
    expect(html).not.toMatch(/<h1[\s>]/);
  });
});
