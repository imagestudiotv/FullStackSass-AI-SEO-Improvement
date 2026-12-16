import { describe, expect, it, vi } from "vitest";

// The page list and the fetch are injected; nothing here reads the database.
vi.mock("@/lib/db", () => ({ db: {} }));

import { EMPTY_SHEET, type BusinessSheet } from "./facts";
import { offersForTopic, offersOnPage, pricesIn, type KnownPage, type OffersDeps, type OffersInput } from "./offers";

const NOW = new Date("2026-12-17T10:00:00Z");
const page = (body: string, title = "Platouri Demo") => `<html><head><title>${title}</title></head><body><nav><a href="/x">Tort 99 lei</a></nav>${body}</body></html>`;
const data = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
const product = (name: string, offers: unknown) => data({ "@graph": [{ "@type": "Product", name, offers }] });

describe("a price in a line", () => {
  it.each([
    ["Platou pentru 6 persoane, de la 180 lei", "de la 180 lei"],
    ["Film di matrimonio €1.900", "€1.900"],
    ["Package 1,900 EUR", "1,900 EUR"],
    ["Półmisek 120,50 zł", "120,50 zł"],
    ["Meniu 35 lei / persoană", "35 lei / persoană"],
    ["Buffet ab 49,90 € pro Person", "ab 49,90 € pro Person"],
    ["Meniuri între 180 și 290 lei", "între 180 și 290 lei"],
    // The 6 belongs to the platter, not to a range.
    ["Platou 6 - 180 lei", "180 lei"],
    ["Livrare 20 lei", null],
    ["Comandă minimă: 100 lei", null],
    ["Buget până la 500 lei", null],
    ["Cel mai mic preț din ultimele 30 de zile: 150 lei", null],
  ])("%s", (line, price) => {
    expect(pricesIn(line)[0]?.text ?? null).toBe(price);
  });
});

describe("the offers on a page", () => {
  it.each<[string, string, [string, string | null, string][]]>([
    ["name and price in one line", `<h1>Platouri</h1><p>Platou pentru 6 persoane, de la 180 lei</p>`, [["Platou pentru 6 persoane", "de la 180 lei", "Platou pentru 6 persoane, de la 180 lei"]]],
    [
      "two sizes of one product",
      `<h1>Platou festiv</h1><ul><li>6 persoane – 180 lei</li><li>10 persoane – 290 lei</li></ul>`,
      [["Platou festiv, 6 persoane", "180 lei", "6 persoane – 180 lei"], ["Platou festiv, 10 persoane", "290 lei", "10 persoane – 290 lei"]],
    ],
    ["two prices nothing tells apart", `<h1>Platou festiv</h1><p>180 lei</p><p>290 lei</p>`, [["Platou festiv", null, "Platou festiv"]]],
    [
      "a crossed-out price",
      `<div><h1>Platou festiv</h1><p><del>220&nbsp;lei</del> <ins>180&nbsp;<span>lei</span></ins></p><p>1,5 kg</p></div><section class="related products"><h3>Tort</h3><p>99 lei</p></section>`,
      [["Platou festiv", "180 lei", "Platou festiv 180 lei 1,5 kg"]],
    ],
    [
      "cards with the price above the name",
      `<div><div><span>180 lei</span><h3>Platou rece</h3></div><div><span>200 lei</span><h3>Platou cald</h3></div></div>`,
      [["Platou rece", "180 lei", "180 lei Platou rece"], ["Platou cald", "200 lei", "200 lei Platou cald"]],
    ],
    ["prices above names without cards", `<div><p>180 lei</p><h3>Platou rece</h3><p>200 lei</p><h3>Platou cald</h3></div>`, []],
    ["product data", `${product("Platou festiv", { "@type": "Offer", price: "180.00", priceCurrency: "RON" })}<h1>Platou</h1>`, [["Platou festiv", "180 RON", "Platou festiv: 180 RON"]]],
    ["product data whose price ran out", `${product("Platou festiv", { "@type": "Offer", price: "180", priceCurrency: "RON", priceValidUntil: "2026-01-01" })}<h1>Platou</h1>`, [["Platou festiv", null, "Platou festiv"]]],
    ["text and data that disagree", `${product("Platou festiv", { "@type": "Offer", price: "150", priceCurrency: "RON" })}<h1>Platou festiv</h1><p>180 lei</p>`, [["Platou festiv", null, "Platou festiv"]]],
    ["no price", `<h1>Platou festiv</h1><p>Preț la cerere. Livrare 20 lei.</p>`, []],
    ["a blog post about somebody's price", `${data({ "@type": "BlogPosting", headline: "x" })}<h1>Platou festiv</h1><p>Platou la rival.example 150 lei</p>`, []],
  ])("%s", (_, body, expected) => {
    expect(offersOnPage(page(body), NOW).offers.map((offer) => [offer.name, offer.price, offer.quote])).toEqual(expected);
  });
});

describe("the offers of a topic", () => {
  const input = (over: Partial<OffersInput> = {}): OffersInput => ({
    website: { id: "w1", url: "https://shop.example/", domain: "shop.example" },
    language: "Romanian",
    topic: { title: "Ce platouri festive alegem pentru 6 persoane", targetKeyword: "platouri festive", relatedKeywords: [] },
    sheet: EMPTY_SHEET,
    ...over,
  });
  const known = (path: string, title: string | null = null): KnownPage => ({ url: `https://shop.example${path}`, title, description: null, verified: true });
  function site(pages: Record<string, string>, listed: string[] = [], cached: KnownPage[] = [], posts: string[] = []) {
    const fetched: string[] = [];
    const deps: OffersDeps = {
      now: () => NOW,
      knownPages: async () => ({ pages: cached, posts, sitemapUrl: null }),
      sitemapPages: async () => listed,
      fetchPage: async (url) => {
        fetched.push(url);
        const html = pages[new URL(url).pathname];
        return html ? { url, html } : null;
      },
    };
    return { deps, fetched };
  }

  it("finds the page about the topic outside the pages already known, and never reads a basket, a filter, a post or another language", async () => {
    const listed = ["/cos/", "/produs/platou-festiv?sort=price", "/blog/platouri-festive/", "/ce-platouri-festive-alegem/", "/en/produs/platou-festiv/", "/produs/tort-ciocolata/", "/produs/platou-festiv/"].map((path) => `https://shop.example${path}`);
    const { deps, fetched } = site(
      { "/produs/platou-festiv/": page(`<h1>Platou festiv</h1><p>180 lei</p><p>Pentru 6 persoane</p>`) },
      [...listed, "https://rival.example/produs/platou-festiv/"],
      [known("/contact/", "Contact"), known("/despre-noi/", "Despre noi")],
      ["https://shop.example/ce-platouri-festive-alegem/"],
    );
    const result = await offersForTopic(input(), deps);
    expect(result.outcome).toBe("found");
    expect(result.offers).toEqual([
      { id: "O1", name: "Platou festiv", quote: "Platou festiv 180 lei Pentru 6 persoane", price: "180 lei", url: "https://shop.example/produs/platou-festiv/", pageTitle: "Platou festiv", origin: "page", observedAt: NOW.toISOString() },
    ]);
    expect(result.pages).toEqual([{ url: "https://shop.example/produs/platou-festiv/", title: "Platou festiv", description: null }]);
    expect(fetched).toEqual(["https://shop.example/produs/platou-festiv/", "https://shop.example/"]);
  });

  it("puts the owner's own price over the page's, and keeps it when the site cannot be read", async () => {
    const sheet: BusinessSheet = { ...EMPTY_SHEET, facts: [{ kind: "price", text: "Platou festiv, 190 lei", sourceUrl: null, origin: "customer" }, { kind: "price", text: "Platou festiv, 170 lei", sourceUrl: "https://shop.example/vechi", origin: "site" }] };
    const cached = [known("/produs/platou-festiv/", "Platou festiv")];
    const answering = await offersForTopic(input({ sheet }), site({ "/produs/platou-festiv/": page(`<h1>Platou festiv</h1><p>180 lei</p>`) }, [], cached).deps);
    expect(answering.offers.map((offer) => [offer.price, offer.origin, offer.url])).toEqual([["190 lei", "customer", null]]);
    const silent = await offersForTopic(input({ sheet }), site({}, [], cached).deps);
    expect([silent.outcome, silent.offers.length]).toEqual(["found", 1]);
  });

  it.each<[string, OffersDeps, string]>([
    ["no pages", site({}).deps, "no_pages"],
    ["pages that do not answer", site({}, ["https://shop.example/produs/platou-festiv/"]).deps, "unreadable"],
    ["nothing on the subject", site({ "/": page("<h1>Flori</h1><p>Buchet 90 lei</p>") }).deps, "no_match"],
    ["the subject without a price", site({ "/produs/platou-festiv/": page("<h1>Platou festiv</h1>") }, ["https://shop.example/produs/platou-festiv/"]).deps, "no_prices"],
    ["a page that sends elsewhere", { ...site({}, ["https://shop.example/produs/platou-festiv/"]).deps, fetchPage: async () => ({ url: "https://rival.example/platou", html: page("<h1>Platou festiv</h1><p>150 lei</p>") }) }, "unreadable"],
    ["everything failing", { knownPages: async () => Promise.reject(new Error("down")), sitemapPages: async () => Promise.reject(new Error("down")), fetchPage: async () => Promise.reject(new Error("down")) }, "no_pages"],
  ])("says why for %s", async (_, deps, outcome) => {
    const result = await offersForTopic(input(), deps);
    expect(result.outcome).toBe(outcome);
    expect(result.offers.filter((offer) => offer.price)).toEqual([]);
  });
});
