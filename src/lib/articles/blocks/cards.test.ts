import * as cheerio from "cheerio";
import { describe, expect, it } from "vitest";

import { prepareForDelivery } from "@/lib/articles/delivery";
import { sanitizeHtml } from "@/lib/articles/sanitize";

import { contactCardHtml, directionsUrl, graphicFigureHtml, mapCardHtml, placeVisualBlocks, telHref } from "./cards";
import { BLOCK_LANGUAGES, blockPalette, blockWords } from "./look";

// A made-up business.
const brand = { name: "Brightframe Studio", color: "#c2a477" };
const map = { brand, language: "English", heading: "Plan Your Lisbon Wedding Film", line: "Visit us to talk through your day.", address: "Rua das Flores 12, 1200-195 Lisboa" };
const contact = { brand, language: "English", heading: "Discuss Your Wedding Film", line: "Write or call us.", email: "hello@brightframe.example", phone: "+351 21 000 0000" };

describe("the cards survive the article sanitizer", () => {
  it.each([
    ["map", () => mapCardHtml(map)],
    ["contact", () => contactCardHtml(contact)],
    ["graphic", () => graphicFigureHtml({ url: "https://cdn.example/graphic.png", alt: "Rates", width: 1280, height: 720 })],
  ])("keeps the %s block exactly as built, styles and all", (kind, build) => {
    const html = build()!;
    expect(html).toContain(`data-repget-block="${kind}"`);
    expect(sanitizeHtml(html)).toBe(html);
    expect(html).toMatch(/style="/);
  });

  it("keeps the blocks' styles through delivery and an editor save with the site's hosts", () => {
    const body = `<h2>One</h2><p>Text</p>${mapCardHtml(map)}${contactCardHtml(contact)}`;
    const saved = sanitizeHtml(body, { siteHosts: new Set(["brightframe.example"]) });
    const $ = cheerio.load(prepareForDelivery(saved, { poweredBy: false }), null, false);
    expect($('[data-repget-block="map"]').attr("style")).toContain("border-radius:16px");
    expect($('[data-repget-block="contact"] a[href^="mailto:"]').text()).toBe("hello@brightframe.example");
    expect($('[data-repget-block="map"] a').attr("href")).toBe(directionsUrl(brand.name, map.address));
  });

  it("gives each block the stable id a rerun replaces it by", () => {
    expect(contactCardHtml(contact)).toMatch(/^<h2 id="article-contact">Discuss Your Wedding Film<\/h2><div data-repget-block="contact"/);
    expect(mapCardHtml(map)).toMatch(/^<div id="article-map" data-repget-block="map"/);
    expect(graphicFigureHtml({ url: "https://cdn.example/g.png", alt: "x", width: 1280, height: 720 })).toMatch(/^<figure id="article-graphic"/);
    // Only a block's root keeps an id.
    expect(sanitizeHtml('<div id="article-map" data-repget-block="map"><div id="inner"><p>x</p></div></div>')).toBe(
      '<div id="article-map" data-repget-block="map"><div><p>x</p></div></div>',
    );
  });

  it("still strips styles and unwraps divs everywhere else, as before", () => {
    expect(sanitizeHtml('<div style="color:red"><p style="color:red">Hi <span style="font-size:40px">there</span></p></div>')).toBe("<p>Hi there</p>");
    // A forged marker on a <p> is not a block root.
    expect(sanitizeHtml('<p data-repget-block="map" style="color:#ff0000">x</p>')).toBe("<p>x</p>");
  });

  it("drops styles a block may not use", () => {
    const html = sanitizeHtml(
      '<div data-repget-block="map" style="position:fixed;top:0;background-image:url(https://evil.example/x.png);color:#111111;width:expression(alert(1))"><p style="display:none;color:red">x</p></div>',
    );
    expect(html).toBe('<div data-repget-block="map" style="color:#111111"><p>x</p></div>');
  });

  it("keeps a card and a customer's HTML block side by side, each by its own rules", () => {
    const card = mapCardHtml(map)!;
    const customer = '<div data-repget-block="html" style="overflow:hidden"><div style="background:linear-gradient(115deg, #e6f3f9, #eef5ff);padding:clamp(10px, 2vw, 22px)"><p style="margin:0">Offer</p></div></div>';
    const body = `<p>Intro</p>${card}<div><p>loose</p></div>${customer}<div style="color:red"><p>after</p></div>`;
    const saved = sanitizeHtml(body);
    // The card's styles stay as built; the customer's gradient and clamp() too, which the card's stricter rules would drop.
    expect(saved).toBe(`<p>Intro</p>${card}<p>loose</p>${customer}<p>after</p>`);
    expect(sanitizeHtml(saved)).toBe(saved);
    // A card's rules do not let a customer's style through, and the reverse.
    expect(sanitizeHtml('<div data-repget-block="map"><p style="background:linear-gradient(#fff, #000);color:#111111">x</p></div>')).toBe(
      '<div data-repget-block="map"><p style="color:#111111">x</p></div>',
    );
    expect(sanitizeHtml('<figure data-repget-block="html" style="color:#111111"><p>x</p></figure>')).toBe("<p>x</p>");
  });
});

describe("escaping and addresses", () => {
  it("escapes every text and keeps scripts out", () => {
    const hostile = '<img src=x onerror=alert(1)>"&\'';
    const html = [
      mapCardHtml({ ...map, brand: { name: hostile, color: "red;background:url(x)" }, heading: hostile, line: hostile, address: hostile }),
      contactCardHtml({ ...contact, brand: { name: hostile, color: null }, heading: hostile, line: hostile }),
    ].join("");
    const $ = cheerio.load(html);
    expect($("script, [onerror]").length).toBe(0);
    expect($("img").length).toBe(0);
    expect($('[data-repget-block="map"]').text()).toContain(hostile);
    // An invalid colour falls back to the neutral look.
    expect(html).toContain(blockPalette(null).accent);
  });

  it("only links http(s), mailto and tel", () => {
    expect(graphicFigureHtml({ url: "javascript:alert(1)", alt: "x", width: 1, height: 1 })).toBeNull();
    expect(graphicFigureHtml({ url: "http://cdn.example/x.png", alt: "x", width: 1, height: 1 })).toBeNull();
    expect(mapCardHtml({ ...map, image: { url: "javascript:alert(1)", width: 10, height: 10, attribution: "x" } })).not.toContain("<img");
    expect(directionsUrl("Brightframe Studio", "Rua das Flores 12, Lisboa")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Brightframe%20Studio%2C%20Rua%20das%20Flores%2012%2C%20Lisboa",
    );
    expect(telHref("+351 (21) 000-0000")).toBe("tel:+351210000000");
    expect(telHref("12")).toBeNull();
  });
});

describe("no data, no block", () => {
  it("gives no map card without an address", () => {
    expect(mapCardHtml({ ...map, address: "  " })).toBeNull();
  });

  it("gives no contact card without an email address or a phone number", () => {
    expect(contactCardHtml({ ...contact, email: null, phone: null })).toBeNull();
    expect(contactCardHtml({ ...contact, email: "not an email", phone: "n/a" })).toBeNull();
    expect(contactCardHtml({ ...contact, email: null })).toContain("tel:+351210000000");
    expect(contactCardHtml({ ...contact, phone: null })).not.toContain("tel:");
  });

  it("uses the plain wording when the article's own is missing, in each language", () => {
    for (const language of BLOCK_LANGUAGES) {
      const words = blockWords(language);
      const html = mapCardHtml({ ...map, language, heading: null, line: null })!;
      expect(cheerio.load(html).text()).toContain(words.getDirections);
      expect(cheerio.load(html).text()).toContain(words.mapHeading(brand.name));
      expect(cheerio.load(contactCardHtml({ ...contact, language, heading: null, line: null })!).text()).toContain(words.contactHeading(brand.name));
    }
    expect(blockWords("Italian").phone).toBe("Telefono");
    expect(blockWords("Japanese").phone).toBe("Phone");
  });
});

describe("placing the blocks", () => {
  const body = "<p>Intro</p><h2>Start</h2><p>A</p><h2>Prices</h2><p>B</p><h2>Booking</h2><p>C</p><h2>FAQ</h2><h3>Q?</h3><p>A.</p>";

  it("puts the graphic and the map card at the end of their sections, and the contact card after the FAQ", () => {
    const out = placeVisualBlocks(body, { graphic: { html: "[G]", h2: 1 }, map: { html: "[M]", h2: 2 }, contact: "[C]" }, { faq: true });
    expect(out).toBe("<p>Intro</p><h2>Start</h2><p>A</p><h2>Prices</h2><p>B</p>[G]<h2>Booking</h2><p>C</p>[M]<h2>FAQ</h2><h3>Q?</h3><p>A.</p>[C]");
  });

  it("puts a block with no usable section just before the FAQ, never in the first section or the FAQ", () => {
    for (const h2 of [0, 3, 9, null]) {
      const out = placeVisualBlocks(body, { graphic: { html: "[G]", h2 }, map: { html: "[M]", h2 } }, { faq: true });
      expect(out).toContain("<p>C</p>[G][M]<h2>FAQ</h2>");
    }
  });

  it("with the TL;DR and the Sources and Recommended lists of part D: counts sections without them, and puts the contact card after the FAQ but before the lists", () => {
    const tldr = '<h2 id="article-tldr">TL;DR</h2><ul><li>x</li></ul>';
    const lists = '<h2 id="article-sources">Sources</h2><ul><li>s</li></ul><h2 id="article-recommended">Recommended</h2><ul><li>r</li></ul>';
    const full = `<p>Intro</p>${tldr}${body.slice("<p>Intro</p>".length)}${lists}`;
    const out = placeVisualBlocks(full, { graphic: { html: "[G]", h2: 1 }, map: { html: "[M]", h2: null }, contact: "[C]" }, { faq: true });
    expect(out).toBe(`<p>Intro</p>${tldr}<h2>Start</h2><p>A</p><h2>Prices</h2><p>B</p>[G]<h2>Booking</h2><p>C</p>[M]<h2>FAQ</h2><h3>Q?</h3><p>A.</p>[C]${lists}`);
    // Without an FAQ the blocks still stay above the lists.
    expect(placeVisualBlocks(`${body}${lists}`, { map: { html: "[M]", h2: null }, contact: "[C]" }, { faq: false })).toBe(`${body}[M][C]${lists}`);
  });

  it("puts them at the end without an FAQ, and changes nothing without blocks", () => {
    expect(placeVisualBlocks(body, { map: { html: "[M]", h2: null }, contact: "[C]" }, { faq: false })).toBe(`${body}[M][C]`);
    expect(placeVisualBlocks(body, {}, { faq: true })).toBe(body);
  });
});
