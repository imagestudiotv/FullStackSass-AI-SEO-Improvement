import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";

import { prepareForDelivery } from "@/lib/articles/delivery";
import { sanitizeHtml } from "@/lib/articles/sanitize";

import { bannerFields, withBannerFields } from "./banner-fields";
import { bannerHtml, bannerLook, bannerVariant, headlineParts, NO_EXTRAS, type BannerBrand, type BannerContent, type BannerExtras, type BannerVariant } from "./banner-html";
import { bannerStripWords } from "./banner-words";
import { contrast } from "./look";

/*
  The banners in each business's own look (client, 17 Dec 2026), for a made-up
  shop, "Northfield Tools" (shop.example).
*/

const HOSTS = new Set(["shop.example", "www.shop.example"]);
const VARIANTS: BannerVariant[] = [0, 1, 2];
const EXTRAS: BannerExtras = {
  second: { text: "Trailers", url: "https://shop.example/trailers" },
  picture: { url: "https://cdn.repget.example/tiller.jpg", width: 720, height: 540, alt: "A red garden tiller", caption: "Tiller T4", pageUrl: "https://shop.example/tillers/t4" },
  phone: { text: "020 7946 0958", href: "tel:+442079460958" },
};
const LOGO = { url: "https://cdn.repget.example/north.png", width: 480, height: 120 };
const brand = (over: Partial<BannerBrand> = {}): BannerBrand => ({ name: "Northfield Tools", color: "#ffb81c", logo: LOGO, ...over });
const build = (kind: "header" | "footer", over: Partial<BannerContent> = {}) =>
  bannerHtml(
    {
      kind, brand: brand(), language: "English", headline: kind === "footer" ? "Choose the tiller that is right for you." : null, line: "Compare tillers, trailers and parts.",
      label: kind === "footer" ? "Tillers & trailers" : null, tagline: kind === "footer" ? "Tools and machines for your projects" : null,
      buttonText: "See the tillers", buttonUrl: "https://shop.example/tillers", extras: kind === "footer" ? EXTRAS : undefined, ...over,
    },
    { siteHosts: HOSTS },
  )!;
const read = (html: string) => cheerio.load(html, null, false);
const words = ($: cheerio.CheerioAPI, selector: string) => $(selector).toArray().map((el) => { const copy = $(el).clone(); copy.find("[aria-hidden]").remove(); return copy.text().trim(); });

describe("every layout", () => {
  it.each(VARIANTS.flatMap((variant) => [["header", variant], ["footer", variant]] as ["header" | "footer", BannerVariant][]))("%s %i: inline styles the sanitizer keeps whole, no fixed widths, and kept through delivery", (kind, variant) => {
    for (const look of [brand({ variant }), brand({ variant, background: "#0b0f19", color: "#22d3ee" }), brand({ variant, color: null, logo: null })]) {
      const html = build(kind, { brand: look });
      expect(sanitizeHtml(html, { siteHosts: HOSTS })).toBe(html);
      expect(html).not.toMatch(/<style|class=|<svg|url\(|position/i);
      const $ = read(html);
      expect($("aside, div, p, a, span, img").toArray().every((el) => Boolean($(el).attr("style")))).toBe(true);
      for (const [, style] of html.matchAll(/style="([^"]*)"/g)) expect(style).not.toMatch(/(^|;)(min-)?width:\d+px/);
      expect(html).toContain("flex-wrap:wrap");
      // The design is the same in the customer's CMS; only the marker's own link rules may differ.
      const delivered = read(prepareForDelivery(`<p>Intro.</p>${html}`, { poweredBy: false, siteHosts: HOSTS, language: "English" }));
      expect(delivered("aside").attr("style")).toBe($("aside").attr("style"));
      expect(delivered("aside img").toArray().map((el) => delivered(el).attr("style"))).toEqual($("img").toArray().map((el) => $(el).attr("style")));
    }
  });

  it.each(VARIANTS)("footer %i shows the logo, label, headline with its end underlined, both buttons, the picture and the number", (variant) => {
    const $ = read(build("footer", { brand: brand({ variant }) }));
    expect(words($, "p")).toEqual(["Tools and machines for your projects", "Tillers & trailers", "Choose the tiller that is right for you.", "Compare tillers, trailers and parts.", "Do you have a question?", "Call Northfield Tools"]);
    expect($("p span").not("[aria-hidden]").text()).toBe("for you.");
    expect($("a").toArray().map((a) => $(a).attr("href"))).toEqual(["https://shop.example/tillers", "https://shop.example/trailers", "https://shop.example/tillers/t4", "tel:+442079460958"]);
    expect($("a[rel], a[target]").length).toBe(0);
    expect($("img").toArray().map((img) => $(img).attr("alt"))).toEqual(["Northfield Tools logo", "A red garden tiller"]);
  });

  it.each(VARIANTS)("footer %i is finished without any of them: nothing empty, nothing made up", (variant) => {
    const $ = read(build("footer", { brand: brand({ variant, logo: null }), label: null, tagline: null, extras: NO_EXTRAS }));
    expect($("img").length).toBe(0);
    expect($("a").length).toBe(1);
    expect($("a[href^='tel:']").length).toBe(0);
    expect(words($, "p")).toEqual(["Choose the tiller that is right for you.", "Compare tillers, trailers and parts."]);
    expect($("div").toArray().filter((el) => $(el).text().trim() === "").length).toBe(0);
    // Its name stands where the logo would.
    expect($("span").first().text()).toBe("Northfield Tools");
  });

  it("are three different designs, and a website always has the same one", () => {
    expect(new Set(VARIANTS.map((variant) => build("footer", { brand: brand({ variant }) }))).size).toBe(3);
    expect(new Set(VARIANTS.map((variant) => build("header", { brand: brand({ variant }) }))).size).toBe(3);
    const ids = Array.from({ length: 300 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const counts = [0, 0, 0];
    for (const id of ids) {
      expect(bannerVariant(id)).toBe(bannerVariant(id));
      counts[bannerVariant(id)] += 1;
    }
    expect(Math.min(...counts)).toBeGreaterThan(60);
  });
});

describe("colours", () => {
  const COLOURS = ["#ffb81c", "#c2410c", "#facc15", "#0f172a", "#22c55e", "#ffffff", "#000000", "#808080", "#7a7a7a", "#3b82f6", "#ffff00", null];
  it.each(COLOURS)("every text reads (4.5:1) with %s, in every layout, on a light and a dark site", (color) => {
    for (const kind of ["header", "footer"] as const) {
      for (const variant of VARIANTS) {
        for (const background of [null, "#0b0f19", "#111111"]) {
          const look = bannerLook(kind, color, { variant, background, buttonColor: "#777777" });
          for (const [text, on] of [[look.text, look.background], [look.muted, look.background], [look.accentText, look.background], [look.buttonText, look.buttonBackground], [look.badgeText, look.badgeBackground], [look.text, look.panel]]) {
            expect(contrast(text, on)).toBeGreaterThanOrEqual(4.5);
          }
          // The button can be seen on the banner.
          expect(contrast(look.buttonBackground, look.background)).toBeGreaterThan(1.2);
        }
      }
    }
  });

  it("are the business's own: its yellow for the line and the button, its background for a dark site", () => {
    const look = bannerLook("footer", "#ffb81c");
    expect(look).toMatchObject({ background: "#ffffff", accent: "#ffb81c", buttonBackground: "#ffb81c", buttonText: "#111827", text: "#111827" });
    expect(bannerLook("footer", "#ffb81c", { background: "#0b0f19" })).toMatchObject({ background: "#0b0f19", text: "#ffffff", accent: "#ffb81c" });
    expect(bannerLook("footer", "#ffb81c", { second: "#1b2a41" }).second).toBe("#1b2a41");
    expect(build("footer")).toContain("border-top:4px solid #ffb81c");
  });

  it("put a white logo on a dark chip, and a dark one on a light chip on a dark site", () => {
    expect(build("footer", { brand: brand({ logo: { ...LOGO, tone: "light" } }) })).toContain("border-radius:8px;background-color:#111827");
    expect(build("footer", { brand: brand({ background: "#0b0f19", logo: { ...LOGO, tone: "dark" } }) })).toContain("border-radius:8px;background-color:#ffffff");
    expect(read(build("footer"))("img").first().parent().attr("style")).not.toContain("background-color");
  });
});

describe("the parts", () => {
  it("underlines the headline's last words, never so little that it looks like a mistake", () => {
    expect(headlineParts("Alege motocultorul potrivit pentru tine.")).toEqual(["Alege motocultorul potrivit", "pentru tine."]);
    expect(headlineParts("Planning your wedding?")).toEqual(["Planning your", "wedding?"]);
    expect(headlineParts("What is it for me ?")).toEqual(["What is it", "for me ?"]);
    expect(headlineParts("Hello")).toEqual(["", "Hello"]);
  });

  it("has the contact strip's words in all nine article languages", () => {
    const languages = ["English", "Spanish", "French", "Italian", "German", "Portuguese", "Dutch", "Polish", "Romanian"];
    expect(new Set(languages.map((language) => bannerStripWords(language).question)).size).toBe(9);
    expect(bannerStripWords("ro-RO").call("Northfield")).toBe("Sunați la Northfield");
    expect(bannerStripWords(null).question).toBe("Do you have a question?");
  });

  it("refuses a picture, page or number that is not a real address", () => {
    const html = build("footer", { extras: { second: { text: "X", url: "javascript:alert(1)" }, picture: { ...EXTRAS.picture!, url: "http://shop.example/a.jpg" }, phone: { text: "1", href: "javascript:1" } } });
    const $ = read(html);
    expect($("a").length).toBe(1);
    expect($("img").length).toBe(1);
  });
});

describe("the editor", () => {
  it.each(VARIANTS)("edits every line and link of layout %i and keeps the design", (variant) => {
    const html = build("footer", { brand: brand({ variant }) });
    const fields = bannerFields(html)!;
    expect(fields).toEqual({
      lines: ["Tools and machines for your projects", "Tillers & trailers", "Choose the tiller that is right for you.", "Compare tillers, trailers and parts.", "Do you have a question?", "Call Northfield Tools", "Trailers", "Tiller T4", "020 7946 0958"],
      buttonText: "See the tillers",
      buttonUrl: "https://shop.example/tillers",
    });
    // Nothing changed: the same banner, byte for byte.
    expect(withBannerFields(html, fields, { siteHosts: HOSTS })).toBe(html);

    const lines = [...fields.lines];
    lines[2] = "Find a tiller <b>today</b>";
    lines[6] = "All trailers";
    lines[8] = "+44 20 7946 0000";
    const $ = read(withBannerFields(html, { ...fields, lines, buttonText: "Our tillers" }, { siteHosts: HOSTS })!);
    expect(words($, "p")[2]).toBe("Find a tiller <b>today</b>");
    expect($("b").length).toBe(0);
    expect($("p span").not("[aria-hidden]").attr("style")).toContain("border-bottom");
    expect(words($, "a")).toEqual(["Our tillers", "All trailers", "Tiller T4", "+44 20 7946 0000"]);
    expect($("a[href^='tel:']").attr("href")).toBe("tel:+442079460000");
    expect($("a [aria-hidden]").length).toBe(read(html)("a [aria-hidden]").length);
  });

  it("takes the whole contact strip away with its number", () => {
    const html = build("footer");
    const fields = bannerFields(html)!;
    const without = withBannerFields(html, { ...fields, lines: fields.lines.map((line, index) => (index === 8 ? "" : line)) }, { siteHosts: HOSTS })!;
    expect(without).not.toContain("tel:");
    expect(bannerFields(without)!.lines).toEqual(["Tools and machines for your projects", "Tillers & trailers", "Choose the tiller that is right for you.", "Compare tillers, trailers and parts.", "Trailers", "Tiller T4"]);
  });

  it("still edits a banner published before this design", () => {
    const old = '<aside data-repget-block="banner-footer" aria-label="From Northfield Tools" style="background-color:#111827"><p style="color:#ffffff">Old headline</p><p style="color:#d1d5db">Old line</p><div style="margin:0"><a href="https://shop.example/" style="color:#111827">Visit</a></div></aside>';
    expect(bannerFields(old)).toEqual({ lines: ["Old headline", "Old line"], buttonText: "Visit", buttonUrl: "https://shop.example/" });
    expect(withBannerFields(old, { lines: ["New headline", "Old line"], buttonText: "Go", buttonUrl: "https://shop.example/" }, { siteHosts: HOSTS })).toBe(old.replace("Old headline", "New headline").replace(">Visit<", ">Go<"));
  });
});
