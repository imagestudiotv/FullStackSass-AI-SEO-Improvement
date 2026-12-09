import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES, localePath, type Locale } from "@/lib/i18n/config";
import { guestCopilotCopy } from "@/lib/i18n/guest-copilot";
import { copilotStoriesCopy } from "@/lib/i18n/home/copilot-stories";

/**
 * The Growth Copilot band (client, 2026-12-08, step-34 design): the design's
 * dark band and words, with the REAL guest Copilot chat on the right instead
 * of the design's canned demo.
 */

vi.mock("next/link", () => ({
  // prefetch is next/link's own prop, not an attribute.
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "prefetch")) }, children),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));

import { CopilotBand } from "./copilot-band";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");

function render(locale: Locale) {
  const href = (path: string) => (locale === "en" ? path : localePath(locale, path));
  return renderToStaticMarkup(createElement(CopilotBand, { locale, href }));
}

describe("Growth Copilot band", () => {
  it.each(LOCALES)("%s: the design's words, its two buttons and the note", (locale) => {
    const t = copilotStoriesCopy(locale).band;
    const html = render(locale);
    expect(html).toMatch(/^<section id="repget-copilot-connect"[^>]*aria-labelledby="repget-copilot-band-title"/);
    expect(html).toContain(`<h2 id="repget-copilot-band-title">${esc(t.titleLead)}<br/>${esc(t.titleRest)}</h2>`);
    for (const text of [t.kicker, t.body, t.note]) expect(html).toContain(esc(text));
    expect(html).toMatch(new RegExp(`<a [^>]*href="/sign-up"[^>]*>${esc(t.unlock)}`));
    expect(html).toMatch(new RegExp(`<a [^>]*href="${localePath(locale, "/tools/growth-copilot")}"[^>]*target="_blank" rel="noopener"[^>]*>${esc(t.tryLive)}`));
  });

  it.each(LOCALES)("%s: the chat is the real guest Copilot, not a canned demo", (locale) => {
    const chat = guestCopilotCopy(locale).chat;
    const html = render(locale);
    expect(html).toContain(`aria-label="${esc(chat.label)}"`);
    expect(html).toContain(`aria-label="${esc(chat.inputLabel)}"`);
    for (const chip of chat.chips) expect(html).toContain(esc(chip));
    expect(html).toContain("<form");
    // The design's demo words never ship.
    for (const demo of ["Interactive demo", "No live AI connection", "Example response"]) expect(html).not.toContain(demo);
    // One h2: the band's; the chat brings no heading of its own.
    expect(html.match(/<h2[\s>]/g)).toHaveLength(1);
  });

  it("renders only the visitor's language", () => {
    const english = copilotStoriesCopy("en").band;
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      const html = render(locale);
      for (const text of [english.titleLead, english.body, english.unlock]) expect(html).not.toContain(esc(text));
    }
  });
});
