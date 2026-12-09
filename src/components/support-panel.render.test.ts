import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES, type Locale } from "@/lib/i18n/config";
import { siteFrameWords } from "@/lib/i18n/frame/site-frame";

/**
 * The RepGet Support button and panel (2026-12-08 design): closed at first,
 * the design's words in every language, "Contact our team" (the live chat, or
 * the contact page without it) and "Try Growth Copilot" (the free tool).
 */

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("@/lib/support/actions", () => ({ recordSupportChatEventAction: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children) }));

import { SupportPanel, supportLinks } from "./support-panel";

const words = Object.fromEntries(LOCALES.map((locale) => [locale, siteFrameWords(locale).support])) as Record<Locale, ReturnType<typeof siteFrameWords>["support"]>;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/'/g, "&#x27;").replace(/"/g, "&quot;");

describe("the support button", () => {
  it("starts closed: a named button controlling a hidden panel", () => {
    nav.pathname = "/";
    const html = renderToStaticMarkup(createElement(SupportPanel, { words }));
    const button = /<button type="button" class="[^"]*" aria-label="Open RepGet support" aria-controls="([^"]+)" aria-expanded="false">/.exec(html);
    expect(button).not.toBeNull();
    expect(html).toMatch(new RegExp(`<aside id="${button![1]}" class="[^"]*" aria-labelledby="[^"]+" hidden="">`));
    expect(html).toContain('src="/images/repget-mark.png"');
  });

  it("has the design's English words", () => {
    nav.pathname = "/pricing";
    const html = renderToStaticMarkup(createElement(SupportPanel, { words }));
    for (const text of ["RepGet Support", "We&#x27;re here to help.", "How can we help?", "Questions about RepGet, your website or your growth plan?", "Contact our team", "Try Growth Copilot"]) {
      expect(html, text).toContain(text);
    }
    expect(html).toContain('aria-label="Close support panel"');
  });

  it.each(LOCALES)("%s: is translated, and leads to the contact page and the Growth Copilot in the page's language", (locale) => {
    nav.pathname = locale === "en" ? "/" : `/${locale}`;
    const html = renderToStaticMarkup(createElement(SupportPanel, { words }));
    const t = words[locale];
    for (const text of [t.open, t.title, t.subtitle, t.heading, t.body, t.contact, t.copilot, t.closePanel]) expect(html).toContain(esc(text));
    const links = supportLinks(locale);
    expect(links.copilot).toBe(locale === "en" ? "/tools/growth-copilot" : `/${locale}/tools/growth-copilot`);
    expect(links.contact).toBe(locale === "en" ? "/contact" : `/${locale}/contact`);
    expect([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1])).toEqual([links.contact, links.copilot]);
  });
});
