import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { IMPROVEMENT_BUBBLE_COPY } from "@/lib/i18n/improvement-bubble";

import { Bubble, bubbleVisible, ImprovementBubble } from "./improvement-bubble";

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));

const props = { id: "o1", href: "/improvements?w=w1&o=o1", besideSetup: true, copy: IMPROVEMENT_BUBBLE_COPY.en };

describe("the website improvement bubble", () => {
  it("says what it is and leads to that improvement", () => {
    const html = renderToStaticMarkup(createElement(Bubble, props));
    expect(html).toContain("New website improvement");
    expect(html).toContain("View recommendation");
    expect(html).toContain('href="/improvements?w=w1&amp;o=o1"');
    expect(html).toContain('aria-label="Close"');
  });

  it("is not in the server's HTML: whether it was closed is only known in the browser", () => {
    expect(renderToStaticMarkup(createElement(ImprovementBubble, props))).toBe("");
  });

  it("stays closed for this improvement, returns for the next, and is not on the improvements page", () => {
    expect(bubbleVisible("o1", null, "/dashboard")).toBe(true);
    expect(bubbleVisible("o1", "o1", "/dashboard")).toBe(false);
    expect(bubbleVisible("o2", "o1", "/dashboard")).toBe(true);
    expect(bubbleVisible("o1", null, "/improvements")).toBe(false);
    expect(bubbleVisible("o1", null, "/websites/w1/improvements")).toBe(false);
  });

  it("has its words in every language", () => {
    for (const locale of LOCALES) for (const text of Object.values(IMPROVEMENT_BUBBLE_COPY[locale])) expect(text.length).toBeGreaterThan(3);
  });
});
