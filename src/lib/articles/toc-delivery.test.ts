import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";

import { poweredByHtml, prepareForDelivery } from "./delivery";
import { guardLinks, siteScope } from "./link-guard";
import { sectionLinksInPaste } from "./link-rel";
import { sanitizeHtml } from "./sanitize";
import { applyTableOfContents, fixSectionLinks, repairSectionLinks } from "./toc";
import { siteUrl } from "@/lib/site-url";

const scope = siteScope({ url: "https://imagestudio.com", domain: "imagestudio.com" });

/** Every "#x" link in the HTML points at an element that has id="x". */
function fragmentsResolve(html: string): boolean {
  const $ = cheerio.load(html, null, false);
  const ids = $("[id]").toArray().map((el) => $(el).attr("id"));
  return $('a[href^="#"]')
    .toArray()
    .every((a) => ids.includes(($(a).attr("href") ?? "").slice(1)));
}

function duplicateIds(html: string): string[] {
  const $ = cheerio.load(html, null, false);
  const ids = $("[id]").toArray().map((el) => $(el).attr("id") as string);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

const ARTICLE =
  "<p>Intro paragraph.</p>" +
  "<h2>Choosing a venue</h2><p>a</p>" +
  "<h3>Indoor options</h3><p>b</p>" +
  "<h2>Choosing a venue</h2><p>c</p>" +
  '<h2 id="1bad">Costs &amp; budget</h2><p>d</p>';

describe("the table of contents", () => {
  it("links every entry to a real, unique heading id, after the introduction", () => {
    const html = applyTableOfContents(ARTICLE, { enabled: true, language: "en" });
    expect(fragmentsResolve(html)).toBe(true);
    expect(duplicateIds(html)).toEqual([]);
    expect(html.startsWith("<p>Intro paragraph.</p><p><strong>Contents</strong></p><ul>")).toBe(true);
    // Duplicate headings get distinct ids; an unsafe id is replaced.
    expect(html).toContain('<li><a href="#choosing-a-venue">Choosing a venue</a></li>');
    expect(html).toContain('<li><a href="#choosing-a-venue-2">Choosing a venue</a></li>');
    expect(html).toContain('<li><a href="#costs-budget">Costs &amp; budget</a></li>');
    // Only main headings are listed.
    expect(html).not.toContain('href="#indoor-options"');
  });

  it("replaces a contents list the writer made instead of adding a second one", () => {
    const written =
      '<ul><li><a href="#nowhere">Nowhere</a></li><li><a href="#also-nowhere">Also nowhere</a></li></ul>' + ARTICLE;
    const html = applyTableOfContents(written, { enabled: true, language: "Italian" });
    expect(html).not.toContain("#nowhere");
    expect(html.match(/<ul>/g)).toHaveLength(1);
    expect(html).toContain("<strong>Indice</strong>");
    expect(fragmentsResolve(html)).toBe(true);
  });

  it("is idempotent", () => {
    const once = applyTableOfContents(ARTICLE, { enabled: true });
    expect(applyTableOfContents(once, { enabled: true })).toBe(once);
  });

  it("with the setting off: no list, and a writer's list is removed, but ids still unique", () => {
    const written = '<p><strong>Contents</strong></p><ul><li><a href="#x">X</a></li></ul>' + ARTICLE;
    const html = applyTableOfContents(written, { enabled: false });
    expect(html).not.toContain("<ul>");
    expect(html).not.toContain("Contents");
    expect(duplicateIds(html)).toEqual([]);
  });

  it("skips a list for an article with fewer than two sections", () => {
    expect(applyTableOfContents("<p>a</p><h2>Only one</h2><p>b</p>", { enabled: true })).not.toContain("<ul>");
  });

  it("keeps heading ids through the sanitizer, and the link checks keep the list", () => {
    const html = applyTableOfContents(ARTICLE, { enabled: true });
    expect(sanitizeHtml(html)).toBe(html);
    const guarded = guardLinks(html, { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 0 });
    expect(guarded.changed).toBe(false);
  });

  it("repairs section links after an edit dropped the ids, pointing them at the same heading", () => {
    const edited = '<ul><li><a href="#choosing-a-venue">Choosing a venue</a></li></ul><h2>Choosing a venue</h2><p>x</p>';
    const repaired = repairSectionLinks(edited);
    expect(fragmentsResolve(repaired)).toBe(true);
    expect(repairSectionLinks(repaired)).toBe(repaired);
  });
});

describe("a contents list copied from one of RepGet's own pages", () => {
  const page = `${siteUrl()}/admin/network/11111111-2222-4333-8444-555555555555`;
  const toc = (base: string) => `<p><strong>Cuprins</strong></p><ul><li><a href="${base}#pret">Preț</a></li><li><a href="${base}#livrare">Livrare</a></li></ul>`;
  const sections = '<h2 id="pret">Preț</h2><p>a</p><h2 id="livrare">Livrare</h2><p>b</p>';
  const save = (html: string) => sanitizeHtml(fixSectionLinks(html), { siteHosts: scope.hosts });
  const right = sanitizeHtml(toc("") + sections);

  it("is the same list again after the paste, the save and the delivery, whichever sees it first", () => {
    const pasted = toc(page) + sections;
    expect(sectionLinksInPaste(pasted)).toBe(toc("") + sections);
    for (const base of [page, "http://localhost:3001/websites/w1/articles/a1", "https://full-stack-sass-ai-seo-improvement-git-x.vercel.app/admin/network/1"]) {
      expect(save(toc(base) + sections)).toBe(right);
      expect(sanitizeHtml(toc(base) + sections)).toBe(right);
      expect(prepareForDelivery(toc(base) + sections, { poweredBy: false })).toBe(prepareForDelivery(right, { poweredBy: false }));
    }
    expect(fixSectionLinks(right)).toBe(right);
  });

  it("finds a section whose id changed by its text, drops a contents entry whose section is gone, unwraps the rest", () => {
    expect(save(toc(page) + '<h2 id="cost-nou">Preț</h2><p>a</p>')).toBe(
      '<p><strong>Cuprins</strong></p><ul><li><a href="#cost-nou">Preț</a></li></ul><h2 id="cost-nou">Preț</h2><p>a</p>',
    );
    expect(save(`<p>Vezi <a href="${page}#altceva">aici</a> sau <a href="${page}">acolo</a>.</p>${sections}`)).toBe(`<p>Vezi aici sau acolo.</p>${sections}`);
  });

  it("leaves a customer's own address alone, whatever its path or section, and RepGet's public pages", () => {
    const own = ["https://imagestudio.com/admin/network/1#pret", "https://imagestudio.com/websites/1/articles/2#pret", "/admin/network/1#pret", "https://demo-shop.vercel.app/websites/menu#pret", `${siteUrl()}/pricing#pret`];
    const html = sanitizeHtml(own.map((href) => `<p><a href="${href}">Preț</a></p>`).join("") + sections, { siteHosts: scope.hosts });
    for (const href of own) expect(html).toContain(`href="${href}"`);
    expect(fixSectionLinks(html)).toBe(html);
    expect(sectionLinksInPaste(html)).toBe(html);
  });
});

describe("the RepGet credit line", () => {
  const body = '<p>Text with <a href="https://imagestudio.com/wedding/">a link</a>.</p><p><img src="https://cdn.test/a.jpg" alt="A" /></p>';

  it("is added exactly once when the setting is on, at the end, linking to RepGet's public site", () => {
    const out = prepareForDelivery(body, { poweredBy: true, siteHosts: scope.hosts });
    expect(out.match(/powered by/gi)).toHaveLength(1);
    expect(out.endsWith(poweredByHtml())).toBe(true);
    expect(poweredByHtml()).toMatch(/^<p><small>This article was powered by <a href="https:\/\/[^"]+\/" target="_blank" rel="noopener nofollow">RepGet<\/a><\/small><\/p>$/);
  });

  it("is a full sentence, long enough that themes and reader scripts do not skip it as a label", () => {
    // imagestudio.com's story panel drops non-heading paragraphs under 24 characters.
    const text = poweredByHtml().replace(/<[^>]+>/g, "");
    expect(text).toBe("This article was powered by RepGet");
    expect(text.length).toBeGreaterThanOrEqual(24);
  });

  it("replaces the earlier, shorter wording on republish - never two credit lines", () => {
    const earlier = `${body}<p><small>Powered by <a href="https://old.example.org/">RepGet</a></small></p>`;
    const out = prepareForDelivery(earlier, { poweredBy: true });
    expect(out.match(/powered by/gi)).toHaveLength(1);
    expect(out.endsWith(poweredByHtml())).toBe(true);
    expect(prepareForDelivery(earlier, { poweredBy: false })).not.toMatch(/powered by/i);
  });

  it("is never added twice - reprocessing and retries change nothing", () => {
    const once = prepareForDelivery(body, { poweredBy: true, siteHosts: scope.hosts });
    expect(prepareForDelivery(once, { poweredBy: true, siteHosts: scope.hosts })).toBe(once);
    // A copy pasted into the body (any URL) is replaced, not doubled.
    const pasted = `${body}<p>Powered by <a href="https://old.example.org/">RepGet</a></p>`;
    expect(prepareForDelivery(pasted, { poweredBy: true }).match(/powered by/gi)).toHaveLength(1);
  });

  it("is absent when the setting is off - even one pasted into the article", () => {
    const pasted = `${body}<p>Powered by <a href="https://old.example.org/">RepGet</a></p>`;
    expect(prepareForDelivery(pasted, { poweredBy: false })).not.toMatch(/Powered by/i);
  });

  it("survives the link checks as an ordinary external link, and is not an internal link", () => {
    const out = prepareForDelivery(body, { poweredBy: true, siteHosts: scope.hosts });
    const guarded = guardLinks(out, { scope, mode: "existing", verdicts: new Map() });
    expect(guarded.html).toContain("powered by");
    expect(guarded.findings.filter((f) => f.href.includes("RepGet") || f.text === "RepGet")).toEqual([]);
  });

  it("makes images fit the article column without touching the theme", () => {
    const out = prepareForDelivery(body, { poweredBy: false });
    expect(out).toContain('style="max-width:100%;height:auto"');
    // The article's first image loads at once; the rest lazily (image-attributes.test.ts).
    expect(out).toContain('loading="eager"');
  });
});

describe("the RepGet credit line in the article's language (2026-12-02)", () => {
  const body = "<p>Testo.</p>";
  const LANGUAGES = ["en", "es", "fr", "it", "de", "ro", "pt", "nl", "pl"];

  it("follows the article's language, by code or name, with the same link; English otherwise", () => {
    expect(poweredByHtml("Italian")).toMatch(/^<p><small>Questo articolo è stato creato con <a href="https:\/\/[^"]+\/" target="_blank" rel="noopener nofollow">RepGet<\/a><\/small><\/p>$/);
    expect(poweredByHtml("it-IT")).toBe(poweredByHtml("it"));
    expect(poweredByHtml("de")).toMatch(/>Dieser Artikel wurde mit <a [^>]+>RepGet<\/a> erstellt<\/small>/);
    expect(poweredByHtml("Japanese")).toBe(poweredByHtml());
    expect(poweredByHtml(null)).toBe(poweredByHtml("en"));
    const link = (html: string) => /<a [^>]+>RepGet<\/a>/.exec(html)?.[0];
    for (const language of LANGUAGES) {
      expect(link(poweredByHtml(language))).toBe(link(poweredByHtml()));
      // Long enough not to be skipped as a label, as in English.
      expect(poweredByHtml(language).replace(/<[^>]+>/g, "").length).toBeGreaterThanOrEqual(24);
    }
    expect(new Set(LANGUAGES.map((language) => poweredByHtml(language))).size).toBe(LANGUAGES.length);
  });

  it("is delivered once in the article's language, and never two lines when re-delivered in any language", () => {
    const italian = prepareForDelivery(body, { poweredBy: true, language: "Italian" });
    expect(italian.endsWith(poweredByHtml("it"))).toBe(true);
    expect(prepareForDelivery(italian, { poweredBy: true, language: "Italian" })).toBe(italian);
    for (const from of LANGUAGES) {
      const delivered = prepareForDelivery(body, { poweredBy: true, language: from });
      for (const to of LANGUAGES) {
        const again = prepareForDelivery(delivered, { poweredBy: true, language: to });
        expect(again.match(/<small>/g)).toHaveLength(1);
        expect(again.endsWith(poweredByHtml(to))).toBe(true);
      }
      expect(prepareForDelivery(delivered, { poweredBy: false })).not.toMatch(/RepGet/);
    }
  });

  it("leaves an ordinary sentence that mentions RepGet alone", () => {
    const own = "<p>Questo articolo parla di RepGet e di altri strumenti.</p>";
    expect(prepareForDelivery(own, { poweredBy: false })).toContain("parla di RepGet");
  });
});
