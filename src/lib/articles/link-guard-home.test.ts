import { describe, expect, it } from "vitest";

import { guardLinks, siteScope, type LinkTarget, type LinkVerdict } from "./link-guard";
import { kindAnchors } from "./useful-pages";

/**
 * The 2026-12-02 rules, on the HTML pass alone: the home page on the first
 * natural mention of the business's name, and the pages useful in any
 * article filling the slots relevance leaves empty. No network, no database.
 */

const ORIGIN = "https://acme-visibility.example";
const HOME = `${ORIGIN}/`;
const scope = siteScope({ url: ORIGIN, domain: "acme-visibility.example" });
const home = { url: HOME, names: ["Acme Visibility", "acme-visibility.example"] };

function ok(url: string): [string, LinkVerdict] {
  return [url, { url, status: "ok", finalUrl: url, httpStatus: 200, reason: "the page exists", title: null, isHtml: true, checkedAt: new Date(0).toISOString() }];
}

const pricing: LinkTarget = { url: `${ORIGIN}/pricing`, title: "Pricing", score: 0, anchors: kindAnchors("pricing") };
const report: LinkTarget = { url: `${ORIGIN}/example-report`, title: "Example report", score: 0, anchors: kindAnchors("example") };
const showcase: LinkTarget = { url: `${ORIGIN}/showcase`, title: "Showcase", score: 0, anchors: kindAnchors("case-study") };

const links = (html: string) => [...html.matchAll(/<a href="([^"]+)">([^<]*)<\/a>/g)].map((m) => [m[1], m[2]]);

const ARTICLE =
  "<p>AI visibility tools show whether assistants mention your business.</p>" +
  '<h2 id="article-tldr">TL;DR</h2><ul><li>Acme Visibility tracks answers daily.</li><li>Compare pricing before you buy.</li></ul>' +
  '<ul><li><a href="#how-it-works">How it works</a></li><li><a href="#faq">Frequently asked questions</a></li></ul>' +
  '<h2 id="how-it-works">How Acme Visibility works</h2>' +
  "<p>Most tools run the same prompts every week. Acme Visibility runs them every day, and acme-visibility.example keeps the history.</p>" +
  "<p>Look at an example report before choosing, and compare the pricing of each tool.</p>" +
  "<table><tbody><tr><td><p>Acme Visibility pricing</p></td></tr></tbody></table>" +
  '<div data-repget-block="html"><p>Acme Visibility</p></div>' +
  '<h2 id="faq">Frequently asked questions</h2><h3>Is Acme Visibility worth it?</h3><p>Acme Visibility suits small teams.</p>';

describe("the home page on the business's name", () => {
  it("links the first natural mention in the body - never a heading, the TL;DR, the contents list, a table, a block or the FAQ", () => {
    const result = guardLinks(ARTICLE, { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, home });
    const found = links(result.html);
    expect(found.filter(([href]) => href === HOME)).toEqual([[HOME, "Acme Visibility"]]);
    // The one linked is in the first body section, not in the TL;DR before it.
    expect(result.html).toContain(`<p>Most tools run the same prompts every week. <a href="${HOME}">Acme Visibility</a> runs them every day`);
    expect(result.html).toContain("<li>Acme Visibility tracks answers daily.</li>");
    expect(result.html).toContain("<h2 id=\"how-it-works\">How Acme Visibility works</h2>");
    expect(result.html).toContain("<h3>Is Acme Visibility worth it?</h3><p>Acme Visibility suits small teams.</p>");
    expect(result.inserted[0]).toMatchObject({ url: HOME, title: "Acme Visibility" });
  });

  it("falls back to the domain when the name is not there, and links nothing when neither is", () => {
    const byDomain = guardLinks("<p>Try acme-visibility.example for a week.</p>", { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, home });
    expect(links(byDomain.html)).toEqual([[HOME, "acme-visibility.example"]]);

    const none = guardLinks("<p>Nothing about the business here.</p>", { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, home });
    expect(none.html).not.toContain("<a ");
    expect(none.inserted).toEqual([]);
  });

  it("does not match the name inside a longer word, an email address or a sub-domain", () => {
    const home2 = { url: HOME, names: ["Acme"] };
    const result = guardLinks("<p>Write to team@acme or visit Acmeville; acme.io is another company.</p><p>Acme helps.</p>", {
      scope,
      mode: "generated",
      verdicts: new Map(),
      maxAutoLinks: 3,
      home: home2,
    });
    expect(links(result.html)).toEqual([[HOME, "Acme"]]);
    expect(result.html).toContain(`<p><a href="${HOME}">Acme</a> helps.</p>`);
  });

  it("keeps the writer's own home link instead of adding a second, and removes a duplicate", () => {
    const written = `<p>See <a href="${HOME}">our site</a>. Acme Visibility helps. Back to <a href="${ORIGIN}">home</a>.</p>`;
    const result = guardLinks(written, { scope, mode: "generated", verdicts: new Map([ok(HOME), ok(ORIGIN)]), maxAutoLinks: 3, home });
    expect(links(result.html).filter(([href]) => href === HOME)).toHaveLength(1);
    expect(result.inserted).toEqual([]);
  });

  it("is never added for a partner's site: only a home page on the article's own website counts", () => {
    const partner = { url: "https://partner-shop.example/", names: ["Acme Visibility"] };
    const result = guardLinks("<p>Acme Visibility helps.</p>", { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, home: partner });
    expect(result.html).not.toContain("<a ");
  });

  it("is never added to stored content (mode existing)", () => {
    const result = guardLinks("<p>Acme Visibility helps.</p>", { scope, mode: "existing", verdicts: new Map(), maxAutoLinks: 3, home });
    expect(result.changed).toBe(false);
  });
});

describe("how the home link counts against internalLinkTarget", () => {
  const body =
    "<p>Acme Visibility checks AI answers.</p>" +
    "<p>Compare the pricing of each tool.</p>" +
    "<p>Open an example report to see the output.</p>" +
    "<p>The showcase has real dashboards.</p>";
  const targets = [pricing, report, showcase];

  it("with 3: the home link and 2 pages", () => {
    const result = guardLinks(body, { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, targets, home });
    expect(result.inserted.map((t) => t.url)).toEqual([HOME, pricing.url, report.url]);
  });

  it("with 1: one page, and the home link on top - once", () => {
    const result = guardLinks(body, { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 1, targets, home });
    expect(result.inserted.map((t) => t.url)).toEqual([HOME, pricing.url]);
  });

  it("with 0: nothing at all", () => {
    const result = guardLinks(body, { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 0, targets, home });
    expect(result.html).not.toContain("<a ");
  });

  it("with no mention of the business: the pages take every slot", () => {
    const result = guardLinks(body.replace("Acme Visibility", "This tool"), { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, targets, home });
    expect(result.inserted.map((t) => t.url)).toEqual([pricing.url, report.url, showcase.url]);
  });

  it("trims the writer's page links to make room for the home link only when one page link stays", () => {
    const written =
      `<p>Acme Visibility checks answers. See <a href="${pricing.url}">pricing</a>, <a href="${report.url}">a report</a> ` +
      `and <a href="${showcase.url}">the showcase</a>.</p>`;
    const verdicts = new Map([ok(pricing.url), ok(report.url), ok(showcase.url)]);
    const result = guardLinks(written, { scope, mode: "generated", verdicts, maxAutoLinks: 3, home });
    const hrefs = links(result.html).map(([href]) => href);
    expect(hrefs).toEqual([HOME, pricing.url, report.url]);
    expect(result.findings.filter((f) => f.outcome === "trimmed")).toHaveLength(1);
  });
});

describe("filling the remaining slots from the useful pages", () => {
  it("uses the kind's own words as anchors when the title's are not in the article", () => {
    const plans: LinkTarget = { url: `${ORIGIN}/plans`, title: "Plans", score: 0, anchors: kindAnchors("pricing") };
    const result = guardLinks("<p>Check the prices before you commit.</p>", { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, targets: [plans] });
    expect(links(result.html)).toEqual([[plans.url, "prices"]]);
  });

  it("puts at most one new link in a paragraph, and none in the TL;DR or the FAQ", () => {
    const html =
      '<h2 id="article-tldr">TL;DR</h2><ul><li>Compare pricing first.</li></ul>' +
      "<h2>Choosing</h2><p>Compare pricing and an example report.</p>" +
      "<h2>FAQ</h2><h3>What about the showcase?</h3><p>The showcase is public.</p>";
    const result = guardLinks(html, { scope, mode: "generated", verdicts: new Map(), maxAutoLinks: 3, targets: [pricing, report, showcase] });
    expect(links(result.html)).toEqual([[pricing.url, "pricing"]]);
    expect(result.html).toContain("<li>Compare pricing first.</li>");
    expect(result.html).toContain("<p>The showcase is public.</p>");
  });
});

describe("a page with what the customer sells", () => {
  const shop = siteScope({ url: "https://shop.example", domain: "shop.example" });
  const page = (url: string, title: string): LinkTarget => ({ url: `https://shop.example${url}`, title, score: 0 });
  const verified = (url: string): [string, LinkVerdict] => [
    url,
    { url, status: "ok", finalUrl: url, httpStatus: 200, reason: "verified", title: "t", isHtml: true, checkedAt: "2026-12-01T00:00:00.000Z" },
  ];
  const run = (html: string, pages: LinkTarget[], language: string, maxAutoLinks = 3, verdicts: [string, LinkVerdict][] = []) =>
    guardLinks(html, { scope: shop, mode: "generated", verdicts: new Map(verdicts), maxAutoLinks, preferred: { pages, names: ["Platouri Demo"], language } }).html;

  it.each([
    ["Romanian", page("/produse/platou-festiv", "Platou festiv | Shop"), "<p>Comanda online e simplă. Alege platourile festive potrivite.</p>", "platourile festive"],
    ["Italian", page("/torte-nuziali", "Torte nuziali"), "<p>Una torta nuziale richiede tempo.</p>", "torta nuziale"],
    ["German", page("/hochzeitstorten", "Hochzeitstorten"), "<p>Die Hochzeitstorte steht im Mittelpunkt.</p>", "Hochzeitstorte"],
    ["English", page("/wedding-cakes", "Order online: wedding cakes"), "<p>Order online or call. A wedding cake for 40 guests is enough.</p>", "wedding cake"],
  ])("is linked on the words that speak of it, in their own form: %s", (language, target, html, anchor) => {
    expect(run(html, [target], language)).toBe(html.replace(anchor, `<a href="${target.url}">${anchor}</a>`));
  });

  it("never in a heading, the TL;DR, the FAQ or a table, nor on a vague or lone word", () => {
    const target = page("/produse/platou-festiv", "Comandă online");
    const html =
      "<h2>TL;DR</h2><ul><li>Un platou festiv ajunge.</li></ul><h2>Platou festiv</h2><p>Comanda online e simplă, un platou ajunge.</p>" +
      "<table><tbody><tr><td><p>platou festiv</p></td></tr></tbody></table><h2>Întrebări frecvente</h2><p>Un platou festiv ajunge.</p>";
    expect(run(html, [target], "Romanian")).toBe(html);
  });

  it("stays within the website's number of links, is not added twice, and leaves a partner link alone", () => {
    const target = page("/platouri", "Platouri");
    const partner = '<a href="https://partner.example/x?a=1&amp;b=2" target="_blank" rel="noopener nofollow">un ghid bun</a>';
    const other = verified("https://shop.example/despre");
    const html = `<p>Citește <a href="https://shop.example/despre">povestea noastră</a> și ${partner}.</p><p>Avem platouri reci.</p>`;
    const result = run(html, [target], "Romanian", 1, [other]);
    expect(result).toBe(`<p>Citește povestea noastră și ${partner}.</p><p>Avem <a href="${target.url}">platouri</a> reci.</p>`);
    expect(run(result, [target], "Romanian", 1, [verified(target.url)])).toBe(result);
  });
});
