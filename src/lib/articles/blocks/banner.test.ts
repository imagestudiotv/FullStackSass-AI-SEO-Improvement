import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";

import { appendEndBlocks, applyTldr, recommendedBlock, sourcesBlock } from "@/lib/articles/article-blocks";
import { prepareForDelivery } from "@/lib/articles/delivery";
import { guardLinks, internalLinkKeys, siteScope } from "@/lib/articles/link-guard";
import { sanitizeHtml } from "@/lib/articles/sanitize";
import { applyTableOfContents } from "@/lib/articles/toc";

import { placeBanners, removeBanners } from "./banner";
import { bannerFields, isBannerHtml, withBannerFields } from "./banner-fields";
import {
  BANNER_SELECTOR,
  bannerContents,
  bannerHtml,
  bannerLook,
  bannerWordsNeeded,
  EMPTY_BANNER_CUSTOM,
  mergeBannerCustom,
  readBannerCustom,
  type BannerContent,
  type BannerSettings,
} from "./banner-html";
import { contactCardHtml } from "./cards";
import { contrast } from "./look";

/*
  The article banners (owner, 2026-12-02): a made-up business, "Brightframe
  Studio", a wedding film studio at brightframe.example.
*/

const HOSTS = new Set(["brightframe.example", "www.brightframe.example"]);
const LOGO = { url: "https://cdn.repget.example/logos/brightframe.png", width: 480, height: 120 };
const SETTINGS: BannerSettings = { enabled: true, header: true, footer: true, custom: { ...EMPTY_BANNER_CUSTOM } };

function content(kind: "header" | "footer", overrides: Partial<BannerContent> = {}): BannerContent {
  return {
    kind,
    brand: { name: "Brightframe Studio", color: "#c2410c", logo: LOGO },
    language: "English",
    headline: kind === "footer" ? "Planning your wedding film?" : null,
    line: kind === "footer" ? "Talk to Brightframe Studio about your day, from the vows to the last dance." : "Brightframe Studio films weddings across Lisbon.",
    buttonText: "Visit Brightframe Studio",
    buttonUrl: "https://brightframe.example/",
    ...overrides,
  };
}

/** A link's words without the arrow beside them, which is only for the eye. */
const linkText = (html: string) => {
  const $ = cheerio.load(html, null, false);
  $("a [aria-hidden]").remove();
  return $("a").text().trim();
};

const header = (overrides?: Partial<BannerContent>) => bannerHtml(content("header", overrides), { siteHosts: HOSTS })!;
const footer = (overrides?: Partial<BannerContent>) => bannerHtml(content("footer", overrides), { siteHosts: HOSTS })!;

describe("the banner block", () => {
  it.each([
    ["header", () => header()],
    ["footer", () => footer()],
    ["header without logo or colour", () => header({ brand: { name: "Brightframe Studio", color: null, logo: null } })],
    ["footer without logo or colour", () => footer({ brand: { name: "Brightframe Studio", color: null, logo: null } })],
  ])("%s: inline styles only, kept exactly by the sanitizer and an editor save", (_name, build) => {
    const html = build();
    expect(html).toMatch(/^<aside data-repget-block="banner-(header|footer)" aria-label="From Brightframe Studio" style="/);
    expect(sanitizeHtml(html, { siteHosts: HOSTS })).toBe(html);
    expect(html).not.toMatch(/<style|class=|<script|url\(/i);
    // Every element that draws something carries its own style.
    const $ = cheerio.load(html, null, false);
    expect($("aside, div, p, a, span, img").toArray().every((el) => Boolean($(el).attr("style")))).toBe(true);
  });

  it("is an aside with an accessible name, one real link to the business's site, and alt text on its logo", () => {
    for (const html of [header(), footer()]) {
      const $ = cheerio.load(html, null, false);
      expect($("aside").length).toBe(1);
      expect($("aside").attr("aria-label")).toBe("From Brightframe Studio");
      expect($("a").length).toBe(1);
      expect($("a").attr("href")).toBe("https://brightframe.example/");
      // The business's own site: a followed link in the same tab.
      expect($("a").attr("rel")).toBeUndefined();
      expect($("img").attr("alt")).toBe("Brightframe Studio logo");
      expect($("img").toArray().every((img) => ($(img).attr("alt") ?? "").trim() !== "")).toBe(true);
    }
  });

  it("is responsive: wraps, no fixed widths in pixels, nothing wider than its box", () => {
    for (const html of [header(), footer()]) {
      const styles = [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1]);
      for (const style of styles) {
        expect(style).not.toMatch(/(^|;)(min-)?width:\d+px/);
      }
      expect(html).toContain("max-width:100%");
    }
    expect(header()).toContain("flex-wrap:wrap");
  });

  it("shows a clean name badge, no picture, without a verified logo", () => {
    const html = header({ brand: { name: "Brightframe Studio", color: "#c2410c", logo: null } });
    const $ = cheerio.load(html, null, false);
    expect($("img").length).toBe(0);
    expect($("span").first().text()).toBe("Brightframe Studio");
    // Only an https logo is ever shown.
    expect(header({ brand: { name: "B", color: null, logo: { url: "http://insecure.example/l.png", width: 10, height: 10 } } })).not.toContain("<img");
  });

  it("differs: a compact header (no headline by default), a fuller footer with a headline", () => {
    const $h = cheerio.load(header(), null, false);
    const $f = cheerio.load(footer(), null, false);
    expect($h("p").length).toBe(1);
    expect($f("p").length).toBe(2);
    expect($f("p").first().text()).toBe("Planning your wedding film?");
    expect(header({ headline: "Wedding films in Lisbon" })).toContain("Wedding films in Lisbon");
  });

  it("falls back to neutral words in the article's language, never an invented offer", () => {
    const plain = { headline: null, line: null, buttonText: null };
    const italianFooter = footer({ ...plain, language: "Italian" });
    const italian = cheerio.load(italianFooter, null, false);
    expect(linkText(italianFooter)).toBe("Scopri Brightframe Studio");
    expect(italian("p").first().text()).toBe("Pronto per il prossimo passo?");
    expect(italian("aside").attr("aria-label")).toBe("Da Brightframe Studio");
    const germanHeader = header({ ...plain, language: "de" });
    const de = cheerio.load(germanHeader, null, false);
    expect(linkText(germanHeader)).toBe("Brightframe Studio besuchen");
    expect(de("p").text()).toBe("Entdecken Sie, was Brightframe Studio für Sie tun kann.");
  });

  it("escapes the business's words and refuses an address that is not http(s)", () => {
    const html = header({ line: `<script>alert(1)</script> "quoted" & more` });
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
    expect(bannerHtml(content("header", { buttonUrl: "javascript:alert(1)" }))).toBeNull();
  });
});

describe("banner colours", () => {
  const pairs = (look: ReturnType<typeof bannerLook>) => [
    [look.text, look.background],
    [look.muted, look.background],
    [look.buttonText, look.buttonBackground],
    [look.badgeText, look.badgeBackground],
  ];

  it.each(["#c2410c", "#facc15", "#0f172a", "#22c55e", "#ffffff", "#808080", "#3b82f6", null])("keep every text readable (4.5:1) with %s", (color) => {
    for (const kind of ["header", "footer"] as const) {
      for (const [fg, bg] of pairs(bannerLook(kind, color))) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("use the brand colour for the line and the button, near-black when the colour is unknown", () => {
    expect(bannerLook("footer", "#c2410c")).toMatchObject({ background: "#ffffff", accent: "#c2410c", buttonBackground: "#c2410c", buttonText: "#ffffff" });
    expect(bannerLook("footer", null)).toMatchObject({ background: "#ffffff", accent: "#111827", buttonBackground: "#111827" });
    expect(bannerLook("footer", "not a colour").accent).toBe("#111827");
    expect(bannerLook("header", null).buttonBackground).toBe("#111827");
  });

  it("take a chosen button colour only when its text reads", () => {
    expect(bannerLook("header", "#c2410c", { buttonColor: "#1d4ed8" }).buttonBackground).toBe("#1d4ed8");
    // Mid grey: neither black nor white text reaches 4.5:1 on it... the default is kept instead.
    const grey = bannerLook("header", "#c2410c", { buttonColor: "#7a7a7a" });
    expect(contrast(grey.buttonText, grey.buttonBackground)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("render: a made-up business with and without logo and colours", () => {
  it.each([
    ["logo and colour", { name: "Brightframe Studio", color: "#c2410c", logo: LOGO }],
    ["no logo, no colour", { name: "Brightframe Studio", color: null, logo: null }],
  ])("%s", (_name, brand) => {
    expect({ header: header({ brand }), footer: footer({ brand }) }).toMatchSnapshot();
  });
});

/* ------------------------------------------------------------------------ */
/* Placement                                                                */
/* ------------------------------------------------------------------------ */

const INTRO = "<p>Choosing a wedding film studio in Lisbon starts with the day you want to remember.</p>";
const TLDR = "<h2>TL;DR</h2><ul><li>Book early.</li><li>Ask for a full film.</li></ul>";
const BODY = "<h2>What a wedding film includes</h2><p>Most packages cover the ceremony.</p><h2>How to choose</h2><p>Watch full films.</p><h2>FAQ</h2><h3>How long?</h3><p>About ten minutes.</p>";

function article(): string {
  const withTldr = applyTldr(`${INTRO}${TLDR}${BODY}`, { enabled: true, language: "English" });
  const withToc = applyTableOfContents(withTldr, { enabled: true, language: "English" });
  return appendEndBlocks(withToc, [
    sourcesBlock([{ url: "https://weddings.example/guide", title: "Wedding guide", publisher: "Weddings" }], "English"),
    recommendedBlock([{ url: "https://brightframe.example/blog/venues", title: "Lisbon venues" }], "English"),
  ]);
}

const order = (html: string) => {
  const $ = cheerio.load(html, null, false);
  return $.root()
    .children()
    .toArray()
    .map((el) => {
      const element = el as unknown as { name: string };
      const marker = $(el).attr("data-repget-block");
      if (marker) return marker;
      const id = $(el).attr("id");
      return id ? `${element.name}#${id}` : element.name;
    });
};

describe("where the banners go", () => {
  it("header after the intro, TL;DR and contents list, before the first section; footer after the FAQ, before Sources and Recommended", () => {
    const html = placeBanners(article(), { header: header(), footer: footer() }, { siteHosts: HOSTS });
    const seq = order(html);
    const at = (name: string) => seq.indexOf(name);
    expect(seq[0]).toBe("p"); // the intro comes first
    expect(at("h2#article-tldr")).toBeLessThan(at("banner-header"));
    expect(at("ul")).toBeLessThan(at("banner-header"));
    expect(seq[at("banner-header") + 1]).toBe("h2#what-a-wedding-film-includes");
    expect(at("h2#faq")).toBeLessThan(at("banner-footer"));
    expect(seq[at("banner-footer") + 1]).toBe("h2#article-sources");
    expect(at("h2#article-recommended")).toBeGreaterThan(at("banner-footer"));
  });

  it("puts the footer before the contact card too", () => {
    const contact = contactCardHtml({ brand: { name: "Brightframe Studio", color: "#c2410c" }, language: "English", heading: null, line: null, email: "hello@brightframe.example", phone: null })!;
    const withContact = appendEndBlocks(`${INTRO}${BODY}`, [{ kind: "contactCard", html: contact }]);
    const seq = order(placeBanners(withContact, { header: header(), footer: footer() }));
    expect(seq[seq.indexOf("banner-footer") + 1]).toBe("h2#article-contact");
  });

  it("never comes before the first paragraph: an article opening with a heading gets it after that section's first paragraph", () => {
    const seq = order(placeBanners(BODY, { header: header() }));
    expect(seq.slice(0, 3)).toEqual(["h2", "p", "banner-header"]);
  });

  it("without sections: header after the first paragraph, footer at the end", () => {
    const seq = order(placeBanners("<p>One.</p><p>Two.</p>", { header: header(), footer: footer() }));
    expect(seq).toEqual(["p", "banner-header", "p", "banner-footer"]);
  });

  it("replaces banners already there: placing twice adds nothing", () => {
    const once = placeBanners(article(), { header: header(), footer: footer() }, { siteHosts: HOSTS });
    const twice = placeBanners(once, { header: header(), footer: footer() }, { siteHosts: HOSTS });
    expect(twice).toBe(once);
    expect(cheerio.load(twice, null, false)(BANNER_SELECTOR).length).toBe(2);
    expect(removeBanners(once)).not.toContain("data-repget-block=\"banner");
  });

  it("changes nothing when there are no banners to place", () => {
    const html = article();
    expect(placeBanners(html, { header: null, footer: null })).toBe(html);
    expect(placeBanners(html, null)).toBe(html);
  });

  it("keeps the contents list on sections only: the banners are not sections", () => {
    const placed = placeBanners(article(), { header: header(), footer: footer() }, { siteHosts: HOSTS });
    const $ = cheerio.load(placed, null, false);
    expect($("h2").length).toBe(cheerio.load(article(), null, false)("h2").length);
  });
});

/* ------------------------------------------------------------------------ */
/* Settings                                                                 */
/* ------------------------------------------------------------------------ */

describe("banner settings", () => {
  it("read a stored value safely: empty, malformed and unsafe values are not set", () => {
    expect(readBannerCustom(null)).toEqual(EMPTY_BANNER_CUSTOM);
    expect(readBannerCustom({})).toEqual(EMPTY_BANNER_CUSTOM);
    expect(
      readBannerCustom({ buttonText: "  Book   a film ", buttonUrl: "javascript:alert(1)", color: "red", buttonColor: "#ABCDEF", headerLine: 42 }),
    ).toEqual({ ...EMPTY_BANNER_CUSTOM, buttonText: "Book a film", buttonColor: "#abcdef" });
    expect(readBannerCustom({ footerLine: "x".repeat(500) }).footerLine).toHaveLength(200);
  });

  it("merge a save over what is stored; null clears one field", () => {
    const stored = { buttonText: "Book a film", footerLine: "Old line" };
    expect(mergeBannerCustom(stored, { footerLine: null, buttonUrl: "https://brightframe.example/contact" })).toEqual({
      ...EMPTY_BANNER_CUSTOM,
      buttonText: "Book a film",
      buttonUrl: "https://brightframe.example/contact",
    });
  });

  it("use the customer's words first, then the article's, then the fallback", () => {
    const words = { headerLine: "Written line", footerHeadline: "Written headline", footerLine: "Written footer", buttonText: "Written button" };
    const base = { brand: { name: "Brightframe Studio", color: null, logo: null }, language: "English", homeUrl: "https://brightframe.example/" };
    const generated = bannerContents({ ...base, settings: SETTINGS, words });
    expect(generated.header?.line).toBe("Written line");
    expect(generated.footer?.headline).toBe("Written headline");
    expect(generated.footer?.buttonUrl).toBe("https://brightframe.example/");

    const custom = { ...EMPTY_BANNER_CUSTOM, headerLine: "My own line", buttonText: "Book a film", buttonUrl: "https://brightframe.example/book", color: "#1d4ed8" };
    const overridden = bannerContents({ ...base, settings: { ...SETTINGS, custom }, words });
    expect(overridden.header?.line).toBe("My own line");
    expect(overridden.header?.buttonText).toBe("Book a film");
    expect(overridden.footer?.buttonUrl).toBe("https://brightframe.example/book");
    expect(overridden.footer?.brand.color).toBe("#1d4ed8");
    expect(overridden.footer?.line).toBe("Written footer");

    const fallback = bannerContents({ ...base, settings: SETTINGS, words: null });
    expect(linkText(bannerHtml(fallback.footer!)!)).toBe("Visit Brightframe Studio");
  });

  it("are switched off as a whole or one banner at a time", () => {
    const base = { brand: { name: "B", color: null, logo: null }, language: null, homeUrl: "https://b.example/", words: null };
    expect(bannerContents({ ...base, settings: { ...SETTINGS, enabled: false } })).toEqual({ header: null, footer: null });
    const footerOnly = bannerContents({ ...base, settings: { ...SETTINGS, header: false } });
    expect(footerOnly.header).toBeNull();
    expect(footerOnly.footer?.kind).toBe("footer");
  });

  it("skip the model call when the customer set every text shown", () => {
    expect(bannerWordsNeeded(SETTINGS)).toBe(true);
    expect(bannerWordsNeeded({ ...SETTINGS, enabled: false })).toBe(false);
    const all = { ...EMPTY_BANNER_CUSTOM, headerLine: "a", footerHeadline: "b", footerLine: "c", buttonText: "d" };
    expect(bannerWordsNeeded({ ...SETTINGS, custom: all })).toBe(false);
    expect(bannerWordsNeeded({ ...SETTINGS, header: false, custom: { ...all, headerLine: null } })).toBe(false);
  });
});

/* ------------------------------------------------------------------------ */
/* Everywhere the article goes                                              */
/* ------------------------------------------------------------------------ */

describe("banners through delivery, the link checks and the editor", () => {
  const placed = () => placeBanners(article(), { header: header(), footer: footer() }, { siteHosts: HOSTS });

  it("keep their design through delivery (WordPress plugin and CMS payload), before the Powered by line", () => {
    const delivered = prepareForDelivery(placed(), { poweredBy: true, siteHosts: HOSTS, language: "English" });
    const $ = cheerio.load(delivered, null, false);
    expect($('aside[data-repget-block="banner-header"]').attr("style")).toContain("border-radius:14px");
    // The logo keeps its own size: not given the article pictures' style.
    expect($('aside[data-repget-block="banner-footer"] img').attr("style")).toContain("height:40px");
    expect($('aside[data-repget-block="banner-footer"] img').attr("loading")).toBe("lazy");
    const seq = order(delivered);
    expect(seq.indexOf("banner-footer")).toBeLessThan(seq.length - 1);
    expect(delivered.trim().endsWith("</p>")).toBe(true);
  });

  it("are not article links: never verified, unwrapped, counted or linked into", () => {
    const scope = siteScope({ url: "https://brightframe.example/" });
    // The only internal links are the banners' buttons (Recommended's link is one too).
    const keys = internalLinkKeys(placed(), scope);
    expect(keys).toEqual(["https://brightframe.example/blog/venues"]);

    const result = guardLinks(placed(), {
      scope,
      mode: "generated",
      verdicts: new Map(),
      maxAutoLinks: 3,
      targets: [{ url: "https://brightframe.example/wedding-films", title: "Wedding films Brightframe Studio Lisbon", score: 5 }],
    });
    const $ = cheerio.load(result.html, null, false);
    expect($(BANNER_SELECTOR).find("a").length).toBe(2);
    expect($(BANNER_SELECTOR).find("a").toArray().map((a) => $(a).attr("href"))).toEqual(["https://brightframe.example/", "https://brightframe.example/"]);
    // An automatic link may go in the text, never inside a banner.
    expect($(BANNER_SELECTOR).find(`a[href="https://brightframe.example/wedding-films"]`).length).toBe(0);
    expect(result.findings.some((finding) => finding.href === "https://brightframe.example/")).toBe(false);
  });

  it("can have their words edited in the editor without losing their design", () => {
    const html = footer();
    expect(isBannerHtml(html)).toBe(true);
    expect(isBannerHtml("<div data-repget-block=\"map\"></div>")).toBe(false);
    const fields = bannerFields(html)!;
    expect(fields).toEqual({
      lines: ["Planning your wedding film?", "Talk to Brightframe Studio about your day, from the vows to the last dance."],
      buttonText: "Visit Brightframe Studio",
      buttonUrl: "https://brightframe.example/",
    });
    const edited = withBannerFields(html, { lines: ["Your film, your way", ""], buttonText: "Book a call", buttonUrl: "https://brightframe.example/contact" }, { siteHosts: HOSTS })!;
    const $ = cheerio.load(edited, null, false);
    expect($("p").length).toBe(1);
    expect($("p").text()).toBe("Your film, your way");
    expect(linkText(edited)).toBe("Book a call");
    expect($("a").attr("href")).toBe("https://brightframe.example/contact");
    expect($("aside").attr("style")).toBe(cheerio.load(html, null, false)("aside").attr("style"));
    // A link that is not http(s) is not taken.
    expect(withBannerFields(html, { ...fields, buttonUrl: "javascript:alert(1)" })).toContain('href="https://brightframe.example/"');
  });
});
