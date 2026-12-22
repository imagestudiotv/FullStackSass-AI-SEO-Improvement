import { describe, expect, it } from "vitest";

import { badgeMarkup, BRAND_MARK_COLORS, classicBadgeMarkup } from "./badge-markup";
import { badgeLinksToRepget } from "./badge-rules";

/** The snippet offered until 22 Dec 2026, as members copied it (light). It is on their websites and must keep counting. */
const CLASSIC_LIGHT =
  '<a href="https://www.repget.com/@sample-bakery" rel="nofollow" style="display:inline-flex;align-items:center;gap:14px;padding:12px 16px;border:1px solid #dddfe6;border-radius:13px;background:#fff;color:#20212a;font:700 14px system-ui,sans-serif;text-decoration:none"><span style="display:block"><span style="display:block;font:600 10px system-ui,sans-serif;letter-spacing:1px;color:#687281">FIND US ON</span><span style="font:800 21px system-ui,sans-serif;color:#20212a"><span style="color:#ff783d">R</span>epGet</span> <span style="font:600 12px system-ui,sans-serif">Network</span></span><span style="background:#fff0e5;color:#e15f23;padding:8px 11px;border-radius:10px;font-size:18px">&#8599;</span></a>';

describe("the Network badge (22 Dec 2026)", () => {
  it("keeps the classic snippet exactly as it was", () => {
    expect(classicBadgeMarkup("https://www.repget.com/", "sample-bakery", "light")).toBe(CLASSIC_LIGHT);
  });

  it("offers a new snippet with RepGet's mark as the R, the same words and link", () => {
    for (const theme of ["light", "dark"] as const) {
      const html = badgeMarkup("https://www.repget.com/", "sample-bakery", theme);
      expect(html.startsWith('<a href="https://www.repget.com/@sample-bakery" rel="nofollow"')).toBe(true);
      expect(html).toContain("FIND US ON");
      expect(html).toContain("</svg>epGet</span>");
      expect(html).toContain("Network");
      expect(html).toContain(BRAND_MARK_COLORS.from);
      // Self-contained: nothing is loaded from RepGet or anywhere else, and no script.
      expect(html).not.toMatch(/<img|<script|url\((?!#)|src=/i);
      expect(html).not.toContain('<span style="color:#ff783d">R</span>');
      expect(html.match(/<a\b/g)).toHaveLength(1);
    }
    // Light and dark on one page do not share a gradient id.
    expect(badgeMarkup("https://www.repget.com", "x", "light")).toContain('id="rgn-badge-r-light"');
    expect(badgeMarkup("https://www.repget.com", "x", "dark")).toContain('id="rgn-badge-r-dark"');
  });

  it("escapes the handle in the address", () => {
    expect(badgeMarkup("https://www.repget.com", 'a"b', "light")).toContain('href="https://www.repget.com/@a%22b"');
  });

  it("is found by the weekly badge check, old and new", () => {
    for (const theme of ["light", "dark"] as const) {
      expect(badgeLinksToRepget(`<footer>${badgeMarkup("https://www.repget.com", "sample-bakery", theme)}</footer>`)).toBe(true);
      expect(badgeLinksToRepget(`<footer>${classicBadgeMarkup("https://www.repget.com", "sample-bakery", theme)}</footer>`)).toBe(true);
    }
  });
});
