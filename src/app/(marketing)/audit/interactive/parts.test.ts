import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { HomePreview } from "@/lib/audit/interactive/types";
import { LOCALES } from "@/lib/i18n/config";
import { dec16AuditCopy } from "@/lib/i18n/dec16-audit";

import { asideKey, parseAside } from "./aside-store";
import { GooglePreview, sharedCard, SharePreview } from "./previews";
import { ScanTips } from "./scan";
import { addressTrail, clip, lengthVerdict } from "./snippet";

const HOME: HomePreview = {
  url: "https://www.example.com/",
  title: "Brightframe Studio - wedding and family photography in Springfield and all the towns around it",
  description: null,
  faviconUrl: null,
  og: { title: null, description: null, image: null },
  x: { card: null, title: null, description: null, image: null },
};

describe("the Google preview", () => {
  it("cuts between words and keeps what was cut", () => {
    expect(clip("one two three", 60)).toEqual({ shown: "one two three", cut: "" });
    expect(clip("one two three four", 15)).toEqual({ shown: "one two three …", cut: "four" });
    // One long word is cut where the room ends.
    expect(clip("x".repeat(20), 10)).toEqual({ shown: `${"x".repeat(10)} …`, cut: "x".repeat(10) });
  });

  it("judges a length in words", () => {
    expect([0, 10, 45, 61].map((length) => lengthVerdict(length, 30, 60))).toEqual(["missing", "short", "good", "long"]);
  });

  it("writes the address as a result does, and survives a broken one", () => {
    expect(addressTrail("https://www.example.com/a%20b/c?x=1")).toEqual({ host: "example.com", trail: "https://www.example.com › a b › c" });
    expect(addressTrail("https://example.com/100%").trail).toContain("100%");
    expect(addressTrail("nonsense")).toEqual({ host: "nonsense", trail: "nonsense" });
  });

  it("shows the cut part and says the description is missing", () => {
    const x = dec16AuditCopy("en").report.google;
    const html = renderToStaticMarkup(createElement(GooglePreview, { home: HOME, siteName: "Brightframe Studio", x }));
    expect(html).toContain('data-meter="long"');
    expect(html).toContain('data-meter="missing"');
    expect(html).toContain("around it</span>");
    expect(html).toContain(x.noDescription.replace(/'/g, "&#x27;"));
    expect(html).toContain('aria-selected="true"');
  });
});

describe("the sharing preview", () => {
  const og = { title: "Og title", description: "Og text", image: "https://example.com/og.png" };

  it("falls back from X's tags to og:, and from og:title to the page's title", () => {
    expect(sharedCard({ ...HOME, og }, "x")).toEqual({ ...og, large: false });
    expect(sharedCard({ ...HOME, og, x: { card: "summary_large_image", title: "X title", description: null, image: null } }, "x")).toEqual({ ...og, title: "X title", large: true });
    expect(sharedCard(HOME, "post")).toEqual({ title: HOME.title, description: null, image: null, large: true });
  });

  it("says what is missing, or that everything is set", () => {
    const x = dec16AuditCopy("en").report.sharing;
    const bare = renderToStaticMarkup(createElement(SharePreview, { home: HOME, x }));
    expect(bare).toContain('data-no-picture="true"');
    for (const note of [x.noPicture, x.noTitle, x.noDescription]) expect(bare).toContain(note.replace(/'/g, "&#x27;"));
    const full = renderToStaticMarkup(createElement(SharePreview, { home: { ...HOME, og }, x }));
    expect(full).toContain(x.allSet.replace(/'/g, "&#x27;"));
    expect(full).toContain('referrerPolicy="no-referrer"');
  });
});

describe("\"This is intentional\"", () => {
  it("is kept per website, and reads anything odd as nothing set aside", () => {
    expect(asideKey("Example.com")).toBe("repget-audit-aside:example.com");
    expect(parseAside(null)).toEqual([]);
    expect(parseAside("{broken")).toEqual([]);
    expect(parseAside('{"a":1}')).toEqual([]);
    expect(parseAside('["multiple_h1","multiple_h1",3,"<script>"]')).toEqual(["multiple_h1"]);
  });
});

describe("the tips while the scan runs", () => {
  it("shows one tip, hides the others from everyone, and speaks every language", () => {
    for (const locale of LOCALES) {
      const { scan } = dec16AuditCopy(locale);
      expect(scan.tips.length).toBeGreaterThan(3);
      const html = renderToStaticMarkup(createElement(ScanTips, { copy: scan }));
      expect(html.match(/aria-hidden="true"[^>]*>[^<]{10,}/g) ?? []).toHaveLength(scan.tips.length - 1);
      expect(html).toContain("<button");
      // Advice, never progress.
      expect(scan.tips.join(" ")).not.toMatch(/\d+ ?%/);
    }
  });
});
