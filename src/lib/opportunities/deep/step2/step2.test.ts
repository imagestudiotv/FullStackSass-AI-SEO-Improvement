import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { SLOW_LCP_MS, VERY_SLOW_LCP_MS, type Finding } from "../../detect/rules";
import { readPage } from "../page";
import type { DeepSite } from "../rules";
import type { PageFacts } from "../types";
import { collectStep2, type Step2Data } from "./collect";
import { readDetail, type PageDetail } from "./detail";
import { STEP2_KINDS } from "./kinds";
import { canSell, languageOf, speedCandidates } from "./pages";
import { SLOW_SECONDS, STEP2_JUDGE, STEP2_RULES, VERY_SLOW_SECONDS } from "./rules";
import { isLanguageName, ownName } from "./words";

const HOST = "https://example.test";
const text = (count: number, word = "lorem") => Array.from({ length: count }, () => word).join(" ");
type Site = Parameters<(typeof STEP2_RULES)[number]>[0];
type PageInput = { path: string; lang?: string; title?: string; words?: number; body?: string; versions?: Record<string, string>; head?: string };

const MENU = ["/wedding-films", "/company-films", "/music-videos", "/drone", "/contact"];
const html = ({ path, lang = "en", title, words = 500, body = "", versions = {}, head = "" }: PageInput, menu: string[] = MENU) =>
  `<html lang="${lang}"><head><title>${title ?? path}</title>${head}${Object.entries(versions)
    .map(([code, to]) => `<link rel="alternate" hreflang="${code}" href="${HOST}${to}">`)
    .join("")}</head><body><header><nav>${menu.map((to) => `<a href="${to}">${to.slice(1)}</a>`).join("")}</nav></header><main><h1>${title ?? path}</h1><p>${text(words)}</p>${body}</main><footer><a href="/contact">Contact</a></footer></body></html>`;
const pageOf = (input: PageInput, menu?: string[]): PageFacts => readPage(html(input, menu), `${HOST}${input.path}`);
const detail = (more: Partial<PageDetail> = {}): PageDetail => ({ words: 60, opening: "lorem", scripted: false, pictures: 1, article: false, service: false, contact: false, reviews: false, questions: false, ...more });

function siteOf(pages: PageFacts[], data: Step2Data = {}, more: Partial<Site> = {}): Site {
  return {
    homepageUrl: `${HOST}/`,
    homepageHtml: null,
    website: { industry: null, description: null, country: null, language: "en", siteLanguages: [], services: [], blogUrl: null },
    deep: { pages, complete: true, ...data } as DeepSite,
    ...more,
  } as Site;
}
const find = (kind: string, site: Site): Finding | null => STEP2_RULES.map((rule) => rule(site)).find((finding) => finding?.kind === kind) ?? null;
const rowsOf = (finding: Finding | null) => (finding?.evidence.rows ?? []) as { text: string; note?: string; detail?: string; values?: Record<string, string | number> }[];
const checkedAll = (pages: PageFacts[], more: Partial<PageDetail> = {}) => Object.fromEntries(pages.map((page) => [page.key, detail({ words: page.words, ...more })]));

describe("which pages count", () => {
  it("takes services, not contact, legal, lists, galleries and profiles, in any language", () => {
    for (const path of ["/wedding-films", "/services/cleaning", "/de/leistungen/malerarbeiten", "/corporate-events", "/legal-advice"]) expect([path, canSell(pageOf({ path, lang: path.startsWith("/de") ? "de" : "en" }))]).toEqual([path, true]);
    for (const path of ["/", "/it/", "/contact", "/it/contatti", "/de/datenschutzerklaerung", "/privacy-policy", "/portfolio/house-in-rome", "/galleria", "/events", "/shop", "/about-us", "/@someone", "/thank-you", "/docs/integrations/x", "/tools/y", "/affiliate-terms", "/testing-page", "/login"]) expect([path, canSell(pageOf({ path }))]).toEqual([path, false]);
    expect(canSell(pageOf({ path: "/page-12", title: "Privacy policy" }))).toBe(false);
    expect(canSell(pageOf({ path: "/cleaning", head: '<meta name="robots" content="noindex">' }))).toBe(false);
  });
  it("does not compare a page whose address and language disagree", () => {
    expect(languageOf(pageOf({ path: "/it/servizi/pulizie", lang: "en" }))).toBeNull();
    expect(languageOf(pageOf({ path: "/it/servizi/pulizie", lang: "it" }))).toBe("it");
  });
});

describe("thin_pages", () => {
  const pages = (thin: Partial<PageInput> = {}) => [pageOf({ path: "/" }), pageOf({ path: "/wedding-films", words: 900 }), pageOf({ path: "/company-films", words: 800 }), pageOf({ path: "/music-videos", words: 700 }), pageOf({ path: "/drone", title: "Drone films", words: 60, ...thin })];
  const run = (list: PageFacts[], more: Partial<PageDetail> = {}) => find("thin_pages", siteOf(list, { checked: checkedAll(list, more) }));

  it("names a short page of the main menu, with what the others have", () => {
    const finding = run(pages());
    expect(finding).toMatchObject({ pageUrl: `${HOST}/`, evidenceKey: "thin_pages", evidence: { confirm: true, total: 1 } });
    expect(rowsOf(finding)).toMatchObject([{ text: "/drone", detail: "Drone films", note: "thin_words", values: { count: 62, usual: 800 } }]);
  });
  it("is quiet without the second look, and when that says there is more than we counted", () => {
    expect(find("thin_pages", siteOf(pages()))).toBeNull();
    expect(run(pages(), { scripted: true })).toBeNull();
    expect(run(pages(), { article: true })).toBeNull();
    expect(run(pages(), { pictures: 14 })).toBeNull();
    expect(run(pages(), { words: 400 })).toBeNull();
  });
  it("is quiet for a page that is not in the menu nor a service", () => {
    expect(run([...pages({ words: 700 }), pageOf({ path: "/summer-in-rome", words: 40 })])).toBeNull();
  });
  it("is quiet when the other pages are short too, or too few", () => {
    expect(run(pages().map((page) => ({ ...page, words: 120 })))).toBeNull();
    expect(run([pages()[0], pages()[1], pages()[4]])).toBeNull();
  });
  it("never compares across languages", () => {
    expect(run([...pages().slice(0, 4), pageOf({ path: "/it/", lang: "it" }, ["/it/drone"]), pageOf({ path: "/it/drone", lang: "it", words: 60 }, ["/it/drone"])])).toBeNull();
  });
  it("leaves a folder alone whose pages are all short on purpose", () => {
    const menu = [...MENU, "/couples/ann", "/couples/eva", "/couples/lia"];
    const couples = ["ann", "eva", "lia"].map((name) => pageOf({ path: `/couples/${name}`, words: 50 }, menu));
    const films = ["/wedding-films", "/company-films", "/music-videos", "/drone", "/interviews", "/live-films"].map((path) => pageOf({ path, words: 800 }, [...menu, "/interviews", "/live-films"]));
    expect(run([pageOf({ path: "/" }, menu), ...films, ...couples])).toBeNull();
  });
  it("stays the same finding when another short page appears", () => {
    const more = [...pages(), pageOf({ path: "/services/editing", words: 30 })];
    expect(rowsOf(run(more))).toHaveLength(2);
    expect(run(more)?.evidenceKey).toBe(run(pages())?.evidenceKey);
    expect(run(more)?.pageUrl).toBe(run(pages())?.pageUrl);
  });
  it("is gone only when every short page could be looked at", () => {
    expect(STEP2_JUDGE.thin_pages?.(siteOf(pages({ words: 600 }), { checked: {} }))).toBe(true);
    expect(STEP2_JUDGE.thin_pages?.(siteOf(pages(), { checked: {} }))).toBe(false);
    expect(STEP2_JUDGE.thin_pages?.(siteOf(pages()))).toBe(false);
  });
});

describe("the second look at a page", () => {
  const look = (body: string, shared?: Map<string, number>) => readDetail(`<html><body>${body}</body></html>`, shared);
  const sentence = `"${text(70, "word")}"`;
  it("knows a text that a script draws", () => {
    expect(look(`<div id="root"></div><script src="/app.js"></script>`).scripted).toBe(true);
    expect(look(`<h1>Roofing</h1><script>var copy = ${sentence};</script>`).scripted).toBe(true);
    expect(look(`<h1>Roofing</h1><noscript>Please enable JavaScript to see this page.</noscript>`).scripted).toBe(true);
    expect(look(`<h1>Roofing</h1><price-list></price-list>`).scripted).toBe(true);
    expect(look(`<h1>Roofing</h1><iframe src="https://widgets.example.test/menu"></iframe>`).scripted).toBe(true);
  });
  it("is not misled by a video, a cookie notice or a form's own notice", () => {
    expect(look(`<h1>Roofing</h1><p>${text(40)}</p><iframe src="https://www.youtube.com/embed/x"></iframe>`).scripted).toBe(false);
    expect(look(`<h1>Roofing</h1><script>var cookies = ${sentence};</script>`, new Map([[text(70, "word"), 70]])).scripted).toBe(false);
    expect(look(`<form><noscript>Please enable JavaScript</noscript><input type="email"></form><p>${text(40)}</p>`).scripted).toBe(false);
  });
  it("finds a way to contact wherever it is, but not in a plain menu link", () => {
    expect(look(`<nav><a href="/contact">Contact</a></nav><footer><a href="/contact">Contact</a></footer>`).contact).toBe(false);
    for (const body of [
      `<nav><a class="btn" href="/contact">Contact</a></nav>`,
      `<a class="sticky" href="/book-now">Book</a>`,
      `<footer><a href="tel:+3900000">Phone</a></footer>`,
      `<footer><form><input type="email"><textarea></textarea></form></footer>`,
      `<footer>Call +39 02 0000 0000</footer>`,
      `<button>Richieda un preventivo</button>`,
      `<script src="https://embed.tawk.to/x"></script>`,
      `<div onclick="go()">Get in touch</div>`,
    ])
      expect([body, look(body).contact]).toEqual([body, true]);
  });
  it("finds reviews and answers in other forms", () => {
    expect(look(`<blockquote>Lovely.</blockquote>`).reviews).toBe(true);
    expect(look(`<div class="elfsight-app-1"></div>`).reviews).toBe(true);
    expect(look(`<p>See the preview of our film in Davis.</p>`).reviews).toBe(false);
    expect(look(`<h3>How long does it take?</h3><h3>What does it cost?</h3>`).questions).toBe(true);
    expect(look(`<div class="elementor-accordion"></div>`).questions).toBe(true);
    expect(look(`<p>${text(30)}</p>`).questions).toBe(false);
  });
  it("counts the words of a page's own <header>", () => {
    expect(look(`<header><nav><a href="/x">${text(20)}</a></nav></header><header><h1>Roofing</h1><p>${text(30)}</p></header>`).words).toBe(31);
  });
});

describe("unfinished_translation", () => {
  const EN = ["/wedding-films", "/company-films", "/music-videos", "/drone"];
  const ES: Record<string, string> = { "/": "/es/", "/wedding-films": "/es/bodas", "/company-films": "/es/empresas", "/music-videos": "/es/videoclips", "/drone": "/es/dron" };
  const both = (path: string) => ({ en: path, es: ES[path] });
  const english = (path: string, versions: Record<string, string> = both(path)) => pageOf({ path, versions });
  const spanish = (path: string, body = "") => pageOf({ path: ES[path], lang: "es", versions: both(path), body }, Object.values(ES));
  const site = (change: Partial<Record<string, PageFacts>> = {}, extra: PageFacts[] = [], data: Step2Data = {}) => siteOf([english("/"), ...EN.map((path) => change[path] ?? english(path)), ...extra], { languageAddresses: [], ...data });

  it("names a main page without a version in a language the others have", () => {
    const rows = rowsOf(find("unfinished_translation", site({ "/drone": english("/drone", { en: "/drone" }) })));
    expect(rows).toMatchObject([{ text: "/drone", note: "translation_missing", values: { languages: "Español" } }]);
  });
  it("is quiet when the sitemap's addresses could not be collected", () => {
    expect(find("unfinished_translation", site({ "/drone": english("/drone", { en: "/drone" }) }, [], { languageAddresses: undefined }))).toBeNull();
  });
  it("is quiet when every page has one, and on a website in one language", () => {
    expect(find("unfinished_translation", site())).toBeNull();
    expect(find("unfinished_translation", siteOf(["/", ...EN].map((path) => english(path, {}))))).toBeNull();
  });
  it("is quiet when most pages have none: the language is only being started", () => {
    const own = (path: string) => english(path, { en: path });
    expect(find("unfinished_translation", site({ "/drone": own("/drone"), "/music-videos": own("/music-videos") }))).toBeNull();
  });
  it("is quiet when a page in that language may be the missing one", () => {
    const alone = english("/drone", { en: "/drone" });
    expect(find("unfinished_translation", site({ "/drone": alone }, [], { languageAddresses: [`${HOST}/es/filmaciones-drone/`] }))).toBeNull();
    const names = pageOf({ path: "/es/aereo", lang: "es", versions: { es: "/es/aereo", en: "/drone" } });
    expect(find("unfinished_translation", site({ "/drone": alone }, [names]))).toBeNull();
    const links = pageOf({ path: "/drone", versions: { en: "/drone" }, body: '<a href="/es/aereo">Leer</a>' });
    expect(find("unfinished_translation", site({ "/drone": links }))).toBeNull();
  });
  it("tells the AI step which pages have no partner, and never an ordinary page or a legal one", () => {
    const rows = rowsOf(find("unfinished_translation", site({ "/drone": english("/drone", { en: "/drone" }) }, [pageOf({ path: "/privacy-policy", versions: { en: "/privacy-policy" } }), pageOf({ path: "/summer-in-rome", versions: { en: "/summer-in-rome" } })], { languageAddresses: [`${HOST}/es/aereo`] })));
    expect(rows).toHaveLength(1);
    expect(rows[0].values?.pagesWithoutPartner).toBe("/es/aereo");
  });
  it("finds a link that leads out of the reader's language", () => {
    const rows = rowsOf(find("unfinished_translation", site({}, [spanish("/wedding-films", '<a href="/drone">Vea nuestro dron</a>'), spanish("/drone")])));
    expect(rows).toEqual([{ text: "/es/bodas", mono: true, detail: "Vea nuestro dron → /drone", note: "translation_link", values: { language: "Español", page: "/es/dron" } }]);
  });
  it("never takes a language switcher, a homepage or the page's own version for a mistake", () => {
    for (const link of ['<a href="/drone">English</a>', '<a href="/drone">EN</a>', '<a href="/drone">🇬🇧</a>', '<a href="/drone">Leer en inglés</a>', '<a href="/">Inicio</a>', '<a href="/wedding-films">Bodas</a>', '<a href="/drone"><img src="x.png"></a>'])
      expect([link, find("unfinished_translation", site({}, [spanish("/wedding-films", link), spanish("/drone")]))]).toEqual([link, null]);
  });
  it("is quiet about a link to a legal text in another language", () => {
    const legal = (path: string, lang: string) => pageOf({ path, lang, versions: { en: "/privacy-policy", es: "/es/privacidad" } }, lang === "es" ? Object.values(ES) : undefined);
    expect(find("unfinished_translation", site({}, [spanish("/wedding-films", '<a href="/privacy-policy">Privacidad</a>'), legal("/privacy-policy", "en"), legal("/es/privacidad", "es")]))).toBeNull();
  });
  it("is quiet about a link when the translation was neither read nor opened", () => {
    const pages = [spanish("/wedding-films", '<a href="/drone">Vea nuestro dron</a>')];
    expect(find("unfinished_translation", site({}, pages))).toBeNull();
    expect(STEP2_JUDGE.unfinished_translation?.(site({}, pages))).toBe(false);
    expect(rowsOf(find("unfinished_translation", site({}, pages, { opened: ["example.test/es/dron"] })))).toMatchObject([{ text: "/es/bodas", values: { page: "/es/dron" } }]);
  });
  it("opens a translation it did not read, and believes it only when it names the page back", async () => {
    const pages = [...site().deep.pages, spanish("/wedding-films", '<a href="/drone">Vea nuestro dron</a>')];
    const collect = async (answer: PageInput | null) => {
      const fetchPage = vi.fn(async (url: string) => (answer ? { url, status: 200, html: html(answer) } : null));
      const { opened } = await collectStep2({ websiteId: "x", homepageUrl: `${HOST}/`, pages, complete: true, sitemapPages: [], kinds: new Set(["unfinished_translation"]), now: new Date() }, { fetchPage });
      expect(fetchPage.mock.calls.map(([url]) => url)).toEqual([`${HOST}/es/dron`]);
      return opened;
    };
    expect(await collect({ path: "/es/dron", lang: "es", versions: both("/drone") })).toEqual(["example.test/es/dron"]);
    expect(await collect({ path: "/es/dron", lang: "en", versions: both("/drone") })).toEqual([]);
    expect(await collect({ path: "/es/dron", lang: "es" })).toEqual([]);
    expect(await collect(null)).toEqual([]);
  });
  it("is gone only when the translated pages were read too", () => {
    const judge = STEP2_JUDGE.unfinished_translation;
    expect(judge?.(site())).toBe(true);
    const cut = site();
    cut.deep.complete = false;
    expect(judge?.(cut)).toBe(false);
    expect(judge?.(siteOf(["/", ...EN].map((path) => english(path, {}))))).toBe(false);
  });
  it("knows a language's name in itself and in others", () => {
    expect([ownName("es"), ownName("it"), ownName("ro")]).toEqual(["Español", "Italiano", "Română"]);
    expect(["Italiano (Italian)", "IT | EN", "Deutsch", "Versione inglese"].every(isLanguageName)).toBe(true);
    expect(["Wedding films", "Contatti", "Vea nuestro dron"].some(isLanguageName)).toBe(false);
  });
});

describe("slow_pages", () => {
  const pages = ["/", ...MENU].map((path) => pageOf({ path }));
  const speed = (...seconds: (number | null)[]) => seconds.map((value, index) => ({ key: pages[index + 1].key, path: pages[index + 1].path, seconds: value }));
  it("uses the homepage's limits", () => {
    expect([SLOW_SECONDS * 1000, VERY_SLOW_SECONDS * 1000]).toEqual([SLOW_LCP_MS, VERY_SLOW_LCP_MS]);
  });
  it("lists the slow ones, slowest first, in seconds, and the fast ones not", () => {
    const finding = find("slow_pages", siteOf(pages, { speed: speed(4.24, 2.1, 7.46) }));
    expect(rowsOf(finding)).toMatchObject([{ text: "/music-videos", values: { seconds: 7.5 } }, { text: "/wedding-films", values: { seconds: 4.2 } }]);
    expect(finding).toMatchObject({ weight: 73, evidence: { confirm: false } });
    // Another page slow next month: the same finding.
    expect(find("slow_pages", siteOf(pages, { speed: speed(8) }))).toMatchObject({ evidenceKey: finding?.evidenceKey, pageUrl: finding?.pageUrl });
  });
  it("says nothing without a measurement", () => {
    expect(find("slow_pages", siteOf(pages))).toBeNull();
    expect(find("slow_pages", siteOf(pages, { speed: speed(null, 4, 3.9) }))).toBeNull();
    expect(STEP2_JUDGE.slow_pages?.(siteOf(pages))).toBe(false);
    expect(STEP2_JUDGE.slow_pages?.(siteOf(pages, { speed: speed(null, 2, 2) }))).toBe(false);
    expect(STEP2_JUDGE.slow_pages?.(siteOf(pages, { speed: speed(1, 2, 2) }))).toBe(true);
  });
  it("chooses three pages of the menu in its own order, never the homepage or the contact page", () => {
    expect(speedCandidates({ pages: [pages[0], ...pages.slice(1).reverse()] }).map((page) => page.path)).toEqual(["/wedding-films", "/company-films", "/music-videos"]);
  });
});

describe("service_page_gaps", () => {
  const reviewed = '<section class="testimonials">Great</section><h2>FAQ</h2>';
  const list = (bodies: string[]) => [pageOf({ path: "/", body: reviewed }), pageOf({ path: "/services/cleaning", body: `${reviewed}<a href="/contact">Contact us</a>` }), ...bodies.map((body, index) => pageOf({ path: `/services/garden-${index + 1}`, body }))];
  const run = (pages: PageFacts[], more: Partial<PageDetail> = {}) => find("service_page_gaps", siteOf(pages, { checked: checkedAll(pages, more) }));
  const act = '<a href="/contact">Contact us</a>';

  it("names a service page where nothing lets a visitor act", () => {
    const finding = run(list([""]));
    expect(rowsOf(finding)).toMatchObject([{ text: "/services/garden-1", note: "gap_contact_reviews_questions" }]);
    expect(rowsOf(finding)[0]).not.toHaveProperty("contact");
    expect(finding?.weight).toBe(65);
  });
  it("is quiet when the second look found a sticky button, a form in the footer, or could not tell", () => {
    expect(run(list([""]), { contact: true })).toBeNull();
    expect(run(list([""]), { scripted: true })).toBeNull();
    expect(run(list([""]), { article: true })).toBeNull();
    expect(find("service_page_gaps", siteOf(list([""])))).toBeNull();
  });
  it("needs two pages when only reviews and answers are missing, and both missing", () => {
    expect(run(list([act]))).toBeNull();
    expect(run(list([act, act]))).toMatchObject({ weight: 52, evidence: { total: 2, rows: [{ note: "gap_reviews_questions" }, { note: "gap_reviews_questions" }] } });
    expect(run(list([act, act]), { questions: true })).toBeNull();
  });
  it("leaves it to the homepage's checks when the website has no reviews or answers at all", () => {
    const bare = [pageOf({ path: "/" }), ...["a", "b", "c"].map((name) => pageOf({ path: `/services/garden-${name}`, body: act }))];
    expect(run(bare)).toBeNull();
  });
  it("is quiet about a page that is not surely a service, and about the list of services", () => {
    const menuOnly = [pageOf({ path: "/", body: reviewed }), pageOf({ path: "/wedding-films" }), pageOf({ path: "/company-films" })];
    expect(run(menuOnly)).toBeNull();
    expect(rowsOf(find("service_page_gaps", { ...siteOf(menuOnly, { checked: checkedAll(menuOnly) }), website: { ...siteOf([]).website, services: ["Wedding film"] } }))).toMatchObject([{ text: "/wedding-films" }]);
    expect(run([...list([act]), pageOf({ path: "/services" })])).toBeNull();
  });
  it("looks for reviews in the page's own language only", () => {
    const german = ["a", "b"].map((name) => pageOf({ path: `/de/leistungen/garten-${name}`, lang: "de", body: act }));
    expect(run([...list([`${act}${reviewed}`]), ...german])).toBeNull();
  });
});

describe("unclear_first_screen", () => {
  const services = ["Dental implants", "Teeth whitening"];
  const home = (title: string, headline: string, under: string, rest = `<h2>Dental implants</h2><p>${text(120)} whitening of teeth</p>`) =>
    `<html lang="en"><head><title>${title}</title></head><body><nav><a href="/x">Menu</a></nav><h1>${headline}</h1><p>${under}</p><p>${text(100)}</p>${rest}</body></html>`;
  const run = (homepageHtml: string | null, own = services) => {
    const site = siteOf(homepageHtml ? [readPage(homepageHtml, `${HOST}/`)] : [], {}, { homepageHtml });
    return { finding: find("unclear_first_screen", { ...site, website: { ...site.website, services: own } }), judged: STEP2_JUDGE.unclear_first_screen?.({ ...site, website: { ...site.website, services: own } }) };
  };
  it("shows a headline that says nothing about the trade", () => {
    const { finding } = run(home("Smith & Sons", "Because you deserve it", "Since 1998, with passion."));
    expect(rowsOf(finding)).toMatchObject([{ text: "Because you deserve it", note: "first_screen" }]);
    expect(String(rowsOf(finding)[0].detail)).toMatch(/^Since 1998, with passion\./);
    expect(finding?.evidence.confirm).toBe(true);
    expect(rowsOf(run(home("Dental implants in Milan", "Welcome to our website", "Since 1998.")).finding)).toHaveLength(1);
  });
  it("is quiet when the headline, the text near it or a clear title says it", () => {
    expect(run(home("Smith", "Dental implants that last", "Since 1998.")).finding).toBeNull();
    expect(run(home("Smith", "Because you deserve it", "Implants and whitening in Milan.")).finding).toBeNull();
    expect(run(home("Dental implants in Milan", "Smith & Sons", "Since 1998.")).finding).toBeNull();
  });
  it("is quiet when the profile's words are not on the page at all, or there are none", () => {
    expect(run(home("Smith", "Because you deserve it", "Since 1998."), ["Zahnimplantate", "Bleaching"])).toEqual({ finding: null, judged: false });
    expect(run(home("Smith", "Because you deserve it", "Since 1998."), [])).toEqual({ finding: null, judged: false });
    expect(run(null)).toEqual({ finding: null, judged: false });
    expect(run('<html><body><div id="root"></div></body></html>')).toEqual({ finding: null, judged: false });
  });
});

describe("collectStep2", () => {
  const list: PageInput[] = [{ path: "/" }, { path: "/wedding-films", words: 900 }, { path: "/company-films", words: 900 }, { path: "/music-videos", words: 900 }, { path: "/drone", words: 40 }];
  const pages = list.map((input) => pageOf(input));
  const answers = (url: string) => ({ url, status: 200, html: html(list.find((input) => `${HOST}${input.path}` === url) ?? list[0]) });
  const input = (kinds: string[], more: object = {}) => ({ websiteId: "x", homepageUrl: `${HOST}/`, pages, complete: true, sitemapPages: [`${HOST}/es/bodas`, `${HOST}/drone`], kinds: new Set(kinds), now: new Date(), ...more });
  const lcp = (lcpMs: number | null) => ({ status: "ok" as const, url: "", metrics: { fcpMs: 1, lcpMs, cls: null, tbtMs: null, speedIndexMs: null, performance: null }, fetchedAt: "", cached: false });
  const slowTests = () => vi.fn(async () => lcp(5200));

  it("does nothing when its kinds are switched off", async () => {
    const fetchPage = vi.fn();
    const measure = slowTests();
    expect(await collectStep2(input(["broken_links"]), { fetchPage, measure })).toEqual({});
    expect(await collectStep2(input([...STEP2_KINDS], { pages: [] }), { fetchPage, measure })).toEqual({});
    expect(fetchPage).not.toHaveBeenCalled();
    expect(measure).not.toHaveBeenCalled();
  });
  it("looks again at the short page only, and the rule then speaks", async () => {
    const fetchPage = vi.fn(async (url: string) => answers(url));
    const data = await collectStep2(input(["thin_pages"]), { fetchPage });
    expect(Object.keys(data.checked ?? {})).toEqual(["example.test/drone"]);
    expect(fetchPage.mock.calls.map(([url]) => url)).toEqual([`${HOST}/`, `${HOST}/drone`]);
    expect(rowsOf(find("thin_pages", siteOf(pages, data)))).toHaveLength(1);
  });
  it("leaves out a page that failed, moved or was cut off", async () => {
    for (const fetchPage of [async () => null, async () => Promise.reject(new Error("down")), async () => answers(`${HOST}/`), async (url: string) => ({ url, status: 200, html: "<html><body><p>half a pa" })]) {
      const data = await collectStep2(input(["thin_pages"]), { fetchPage });
      expect(data.checked).toEqual({});
      expect(find("thin_pages", siteOf(pages, data))).toBeNull();
    }
  });
  it("measures three pages at the same time, and keeps a failed test apart", async () => {
    let running = 0;
    let most = 0;
    const measure = vi.fn(async (url: string) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
      return url.endsWith("/drone") ? { status: "failed" as const, error: "x" } : lcp(url.endsWith("/music-videos") ? null : 5200);
    });
    const { speed } = await collectStep2(input(["slow_pages"]), { measure });
    expect(most).toBe(3);
    expect(speed?.map((page) => [page.path, page.seconds])).toEqual([["/wedding-films", 5.2], ["/company-films", 5.2], ["/music-videos", null]]);
  });
  it("has no result without a key", async () => {
    const data = await collectStep2(input(["slow_pages"]), { measure: async () => ({ status: "unavailable" }) });
    expect(data.speed).toBeUndefined();
    expect(find("slow_pages", siteOf(pages, data))).toBeNull();
  });
  it("stops at its own time limit with what it has, and is not changed afterwards", async () => {
    let finish: (value: ReturnType<typeof lcp>) => void = () => undefined;
    const measure = vi.fn(async (url: string) => (url.endsWith("/wedding-films") ? lcp(5200) : new Promise<ReturnType<typeof lcp>>((resolve) => (finish = resolve))));
    const started = Date.now();
    const data = await collectStep2(input(["slow_pages"]), { measure, ms: 60 });
    expect(Date.now() - started).toBeLessThan(1500);
    expect(data.speed?.map((page) => page.seconds)).toEqual([5.2, null, null]);
    finish(lcp(9000));
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(data.speed?.map((page) => page.seconds)).toEqual([5.2, null, null]);
  });
  it("asks for at most four things at once", async () => {
    let running = 0;
    let most = 0;
    const busy = async <T,>(value: T) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 3));
      running -= 1;
      return value;
    };
    const many = [...pages, ...Array.from({ length: 12 }, (_, index) => pageOf({ path: `/services/x-${index}`, words: 20 }))];
    const fetchPage = vi.fn(async (url: string) => busy({ ...answers(`${HOST}/drone`), url }));
    await collectStep2(input([...STEP2_KINDS], { pages: many }), { fetchPage, measure: async () => busy(lcp(1000)) });
    expect(most).toBeLessThanOrEqual(4);
    expect(fetchPage.mock.calls.length).toBeLessThanOrEqual(17);
  });
  it("keeps the sitemap's addresses in a language folder", async () => {
    expect((await collectStep2(input(["unfinished_translation"]))).languageAddresses).toEqual([`${HOST}/es/bodas`]);
  });
});
