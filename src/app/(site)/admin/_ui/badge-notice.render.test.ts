import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BadgeNotice } from "./badge-notice";

// As lib/admin/failed-articles.ts says it (not imported: that module reads the database).
const FAILED_ARTICLES_WHAT = "failed in the last 30 days";

/**
 * Admin -> Articles' notice (tester, 2026-12-15: it never showed): a line with
 * no singular of its own reads as `what` for one, and the page's Dismiss sits
 * at the end of the line it is keyed to.
 */
describe("the badge notice", () => {
  const failed = (count: number) => ({
    kind: "waiting" as const,
    count,
    what: FAILED_ARTICLES_WHAT,
    href: "/admin/articles?status=failed",
    label: "Show them (Status: Failed)",
  });
  const render = (count: number) =>
    renderToStaticMarkup(
      createElement(BadgeNotice, {
        page: "Articles",
        items: [failed(count)],
        actions: { [FAILED_ARTICLES_WHAT]: (n: number) => createElement("button", { type: "button" }, n === 1 ? "Dismiss" : `Dismiss all ${n}`) },
      }),
    );

  it("shows one failed article with its Dismiss", () => {
    const html = render(1);
    expect(html).toContain("Why Articles shows 1 in the menu");
    expect(html).toContain(`1 ${FAILED_ARTICLES_WHAT}`);
    expect(html).not.toContain("undefined");
    expect(html).toContain('href="/admin/articles?status=failed"');
    expect(html).toContain(">Dismiss</button>");
  });

  it("offers Dismiss all for several", () => {
    const html = render(3);
    expect(html).toContain(`3 ${FAILED_ARTICLES_WHAT}`);
    expect(html).toContain("Dismiss all 3");
  });

  it("shows nothing when nothing failed", () => {
    expect(render(0)).toBe("");
  });
});
