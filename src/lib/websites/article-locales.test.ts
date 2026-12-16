import { describe, expect, it } from "vitest";

import { usefulPageKind } from "@/lib/articles/useful-pages";
import { roleOf } from "@/lib/quality/site-reader";

import { ARTICLE_LANGUAGES, shopPage, shopSite, utilityPage } from "./article-locales";
import { SUPPORTED_LANGUAGES } from "./languages";

const at = (path: string) => `https://shop.example/${path}`;

/** One row per article language: About, services, products, shop, menu, prices, contact, cart. */
const ADDRESSES: Record<(typeof ARTICLE_LANGUAGES)[number], string[]> = {
  English: ["about-us", "services", "products", "shop", "menu", "pricing", "contact", "cart"],
  Spanish: ["quienes-somos", "servicios", "productos", "tienda", "la-carta", "precios", "contacto", "carrito"],
  French: ["a-propos", "prestations", "produits", "boutique", "notre-carte", "tarifs", "nous-contacter", "panier"],
  Italian: ["chi-siamo", "servizi", "prodotti", "negozio", "menu", "listino-prezzi", "contatti", "carrello"],
  German: ["ueber-uns", "leistungen", "produkte", "onlineshop", "speisekarte", "preise", "kontakt", "warenkorb"],
  Portuguese: ["quem-somos", "servicos", "produtos", "loja", "cardapio", "precos", "fale-conosco", "carrinho"],
  Dutch: ["over-ons", "diensten", "producten", "webwinkel", "menukaart", "prijslijst", "contacteer-ons", "winkelwagen"],
  Polish: ["o-nas", "us%C5%82ugi", "produkty", "sklep", "jadlospis", "cennik", "kontakt", "koszyk"],
  Romanian: ["despre-noi", "servicii", "produse", "magazin", "meniu", "pre%C8%9Buri", "contactati-ne", "cosul-meu"],
};

describe("what an address says, in every article language", () => {
  it("covers the languages articles are written in", () => {
    expect([...ARTICLE_LANGUAGES].sort()).toEqual(SUPPORTED_LANGUAGES.map((language) => language.value).sort());
  });

  it.each(Object.entries(ADDRESSES))("%s: the site reader and the link finder agree", (language, [about, service, product, shop, menu, prices, contact, cart]) => {
    expect([about, service, product, shop, menu, prices, contact, cart].map((path) => roleOf(at(path), language))).toEqual([
      "about", "services", "services", "services", "services", "pricing", "contact", null,
    ]);
    expect([service, product, shop, menu, prices, contact, cart].map((path) => usefulPageKind(at(path)))).toEqual([
      "service", "product", "product", "product", "pricing", "contact", null,
    ]);
  });

  it("reads a word of two meanings in the site's own language", () => {
    expect(roleOf(at("magazin/platou-festiv"), "ro-RO")).toBe("services");
    expect(roleOf(at("magazin/ein-beitrag"), "de")).toBe("blog");
  });

  it("does not take a post for a shop, or a gift basket for a cart", () => {
    expect(roleOf(at("cum-alegi-un-magazin-online-bun"), "ro")).toBeNull();
    expect(usefulPageKind(at("how-to-open-an-online-shop"))).toBeNull();
    expect(utilityPage(at("cos-cadou"))).toBe(false);
    expect(utilityPage(at("cos"))).toBe(true);
  });
});

describe("an online shop's addresses", () => {
  it.each([
    ["Shopify", ["collections/platters", "collections/platters/products/cheese", "products/cheese", "cart"], ["category", "product", "product", null]],
    ["a WooCommerce shop, whose /category/ is its blog", ["categorie-produs/platouri", "produs/platou-mic", "category/noutati", "cos", "wp-content/a"], ["category", "product", null, null, null]],
    ["a shop with plain categories", ["category/platters", "product/cheese", "checkout", "category/platters/page/2"], ["category", "product", null, null]],
    ["nested folders", ["produse/platouri", "produse/platouri/platou-mic", "ro/cos"], ["category", "product", null]],
    ["no shop", ["category/news", "services/catering"], [null, null]],
  ])("%s", (_name, paths, kinds) => {
    const urls = paths.map(at);
    const site = shopSite(urls);
    expect(urls.map((url) => shopPage(url, site))).toEqual(kinds);
  });
});
