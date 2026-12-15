import { describe, expect, it, vi } from "vitest";

import { pageKey, readPage } from "./page";
import { FOLDER_PAGES, folderOf, isMainPage, readMainPages } from "./read";

/** Reading a website's main pages for the deeper checks (15 Dec). Nothing is fetched. */

const HOME = "https://www.example.test/";
const doc = (body: string, head = "", lang = "en") => `<html lang="${lang}"><head>${head}</head><body>${body}</body></html>`;

describe("pageKey", () => {
  it("is the same for every form of one address", () => {
    const forms = ["https://www.example.test/about/", "http://example.test/about", "https://EXAMPLE.test/about?x=1#team"];
    expect(new Set(forms.map(pageKey))).toEqual(new Set(["example.test/about"]));
    expect(pageKey(HOME)).toBe("example.test/");
  });
});

describe("readPage", () => {
  it("counts the page's own words, not the menu's and the footer's, and knows where each link sits", () => {
    const page = readPage(
      doc(
        `<header><a href="/menu-page">Menu page</a><p>header words here</p></header><main><h1>Drone filming</h1><p>We film from the air.</p><p>Every week.</p><a href="/about#team">About us</a><a href="https://other.test/x">Partner</a></main><footer><a href="/legal">Legal</a> footer words</footer>`,
        `<title> Drone
         filming </title><meta name="description" content="From the air">`,
      ),
      HOME,
    );
    expect(page).toMatchObject({ lang: "en", title: "Drone filming", description: "From the air", h1: ["Drone filming"], noindex: false, path: "/" });
    expect(page.words).toBe("Drone filming We film from the air. Every week. About us Partner".split(" ").length);
    expect(page.links.map(({ key, place, internal }) => [key, place, internal])).toEqual([
      ["example.test/menu-page", "menu", true],
      ["example.test/about", "body", true],
      ["other.test/x", "body", false],
      ["example.test/legal", "footer", true],
    ]);
  });

  it("finds a way to act only in the page's own content", () => {
    expect(readPage(doc(`<header><a href="/contact">Contact</a></header><main>Text</main><footer><a href="tel:1">Call</a></footer>`), HOME).action).toBe(false);
    expect(readPage(doc(`<main><a href="/contact">Write to us</a></main>`), HOME).action).toBe(true);
    expect(readPage(doc(`<main><a href="/x">Prenota ora</a></main>`), HOME).action).toBe(true);
    expect(readPage(doc(`<main><form><input type="email"></form></main>`), HOME)).toMatchObject({ form: true, action: true });
    // A search box is not a way to get in touch.
    expect(readPage(doc(`<main><form><input type="search"></form></main>`), HOME)).toMatchObject({ form: false, action: false });
  });

  it("sees reviews, questions, language versions and pictures that lead nowhere", () => {
    const page = readPage(
      doc(
        `<header><a href="#"><img src="logo.png"></a></header><main><div class="elementor-testimonial testimonial">Great</div><h2>Frequently asked questions</h2><a href="#"><img src="1.jpg"></a><a><img src="2.jpg"></a><a href="/film"><img src="3.jpg"></a><div style="display:none"><a href="#"><img src="4.jpg"></a></div></main>`,
        `<meta name="robots" content="noindex, follow"><link rel="alternate" hreflang="it-IT" href="/it/"><link rel="alternate" hreflang="x-default" href="/">`,
      ),
      HOME,
    );
    expect(page).toMatchObject({ reviews: true, questions: true, deadPictures: 2, noindex: true, versions: [{ lang: "it", key: "example.test/it" }] });
  });
});

describe("readMainPages", () => {
  it("leaves out posts, files and account screens", () => {
    expect(["/services", "/wedding-videographer"].every((path) => isMainPage(`https://a.test${path}`))).toBe(true);
    expect(["/blog/x", "/editorial/post/x", "/2026/01/x", "/cart", "/login", "/a.pdf", "/page/2", "/tag/film"].some((path) => isMainPage(`https://a.test${path}`))).toBe(false);
  });

  const site = (pages: Record<string, string | number>) =>
    vi.fn(async (url: string) => {
      const answer = pages[new URL(url).pathname];
      return answer === undefined ? null : typeof answer === "number" ? { url, status: answer, html: "" } : { url, status: 200, html: answer };
    });

  it("follows links and the sitemap, its own language first, each page once", async () => {
    const fetchPage = site({ "/it/servizi": doc("Servizi", "", "it"), "/services/": doc(`<main><a href="/deep">Deep</a></main>`), "/deep": doc("Deep"), "/from-sitemap": doc("Map"), "/gone": 404 });
    const html = doc(`<main><a href="/it/servizi">Italiano</a><a href="/services/">Services</a><a href="/services?x=1">Again</a><a href="/blog/post">Post</a><a href="https://other.test/">Other</a><a href="/gone">Gone</a></main>`);
    const { pages, complete } = await readMainPages({ homepageUrl: HOME, homepageHtml: html, sitemapPages: ["https://example.test/from-sitemap"] }, { fetchPage });
    expect(pages[0].key).toBe("example.test/");
    expect(pages.map((page) => page.key).sort()).toEqual(["example.test/", "example.test/deep", "example.test/from-sitemap", "example.test/it/servizi", "example.test/services"]);
    expect(complete).toBe(true);
    expect(fetchPage.mock.calls.map(([url]) => new URL(url).pathname).indexOf("/it/servizi")).toBeGreaterThan(0);
    expect(fetchPage).toHaveBeenCalledTimes(5);
  });

  it("leaves room for the rest when a folder holds hundreds of alike pages", async () => {
    expect([folderOf("https://a.test/x"), folderOf("https://a.test/it/x"), folderOf("https://a.test/it/shop/x"), folderOf("https://a.test/@ada")]).toEqual([null, null, "/shop", "/@"]);
    const shop = Array.from({ length: 40 }, (_, i) => `/shop/item-${i}`);
    const { pages, complete } = await readMainPages({ homepageUrl: HOME, homepageHtml: doc([...shop, "/about"].map((path) => `<a href="${path}">P</a>`).join("")), sitemapPages: [] }, { fetchPage: site({ ...Object.fromEntries(shop.map((path) => [path, doc(path)])), "/about": doc("About") }) });
    expect(pages).toHaveLength(1 + FOLDER_PAGES + 1);
    expect(complete).toBe(true);
  });

  it("says when it did not read everything: the limit, or a page that does not answer", async () => {
    const many = doc(`<main>${Array.from({ length: 9 }, (_, i) => `<a href="/p${i}">P</a>`).join("")}</main>`);
    const all = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`/p${i}`, doc(`Page ${i}`)]));
    const cut = await readMainPages({ homepageUrl: HOME, homepageHtml: many, sitemapPages: [] }, { fetchPage: site(all), limit: 4 });
    expect(cut.pages).toHaveLength(4);
    expect(cut.complete).toBe(false);
    const silent = await readMainPages({ homepageUrl: HOME, homepageHtml: doc(`<a href="/x">X</a>`), sitemapPages: [] }, { fetchPage: site({}) });
    expect(silent).toMatchObject({ complete: false });
    expect(await readMainPages({ homepageUrl: HOME, homepageHtml: null, sitemapPages: [] }, { fetchPage: site({}) })).toEqual({ pages: [], complete: false });
  });
});
