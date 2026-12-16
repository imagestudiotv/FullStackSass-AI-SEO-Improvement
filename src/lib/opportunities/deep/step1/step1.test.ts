import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { STEP1_COPY } from "@/lib/i18n/improvement-checks/step1";

import type { Finding, SiteSnapshot } from "../../detect/rules";
import type { CollectInput } from "../load";
import { readPage } from "../page";
import type { DeepSite } from "../rules";
import type { FactsEvidence, PageFacts } from "../types";
import { brokenLinks, judgeBroken } from "./broken";
import { collectStep1, type Ask, type LinkCheck } from "./collect";
import { hiddenPages, judgeHidden } from "./hidden";
import { STEP1_KINDS } from "./kinds";
import type { BrokenLink } from "./links";
import { aboutTheBusiness, homepageNames, menuNeedsScript, titleSays } from "./pages";
import { STEP1_JUDGE, STEP1_NOTES } from "./rules";
import { weakTitles } from "./titles";

/** Step 1 of the deeper checks: titles in Google, pages nobody finds, links to nowhere. Nothing is fetched. */

const HOME = "https://www.rossi.test/";
const text = (words: number, seed = "") => Array.from({ length: words }, (_, i) => `word${seed}${i}`).join(" ");
const list = (paths: string[]) => paths.map((path) => `<a href="${path}">Go ${path}</a>`).join("");

type Doc = { title?: string; description?: string; menu?: string[]; body?: string; footer?: string[]; words?: number; lang?: string; head?: string };
const html = ({ title, description, menu = [], body = "", footer = [], words = 200, lang = "en", head = "" }: Doc, seed = "") =>
  `<html lang="${lang}"><head>${title === undefined ? "" : `<title>${title}</title>`}${description === undefined ? "" : `<meta name="description" content="${description}">`}${head}</head><body><header><nav>${list(menu)}</nav></header><main>${body}<p>${text(words, seed)}</p></main><footer>${list(footer)}</footer></body></html>`;
const page = (path: string, doc: Doc = {}): PageFacts => readPage(html({ title: `A good long title for ${path} in Rome | Rossi`, description: `About ${path}`, ...doc }, path.replace(/\W/g, "")), new URL(path, HOME).toString());

const links = (over: Partial<LinkCheck> = {}): LinkCheck => ({ broken: [], checked: 0, finished: true, leadsTo: {}, answered: [], pages: [], blog: { state: "none", index: [], articles: [] }, ...over });
const site = (pages: PageFacts[], over: { deep?: Partial<DeepSite>; homepageHtml?: string | null; statuses?: { url: string; statusCode: number }[]; blogUrl?: string; posts?: string[] } = {}) =>
  ({ homepageUrl: HOME, homepageHtml: over.homepageHtml === undefined ? "<html><body><nav></nav></body></html>" : over.homepageHtml, pages: (over.statuses ?? []).map((item) => ({ ...item, title: null, h1: null })), posts: (over.posts ?? []).map((url) => ({ url, publishedAt: null })), sitemap: [], website: { blogUrl: over.blogUrl ?? null }, deep: { pages, complete: true, ...over.deep } }) as unknown as SiteSnapshot & { deep: DeepSite };
const facts = (finding: Finding | null) => finding?.evidence as unknown as FactsEvidence | undefined;
const rows = (finding: Finding | null) => facts(finding)?.rows.map((row) => [row.url ? new URL(row.url).pathname : row.detail ?? row.text, row.note]) ?? [];

describe("weak_titles", () => {
  const home = page("/", { title: "Film and photo production in Italy | Rossi" });

  it("finds titles too general without the business's name, the same title and description, and no description", () => {
    const found = weakTitles(
      site([
        home,
        page("/drone", { title: "Drone | Rossi", description: "We film" }),
        page("/reel", { title: "Reel | Rossi", description: "We film" }),
        page("/video-a", { title: "Video production for hotels in Rome | Rossi" }),
        page("/video-b", { title: "Video production for hotels in Rome | Rossi" }),
        page("/weddings", { description: undefined }),
      ]),
    );
    expect(found).toMatchObject({ kind: "weak_titles", pageUrl: HOME, evidenceKey: "weak_titles" });
    expect(facts(found)).toMatchObject({ style: "google", confirm: true });
    expect(rows(found)).toEqual([
      ["/drone", "title_general_description_same"],
      ["/reel", "title_general_description_same"],
      ["/video-a", "title_same"],
      ["/video-b", "title_same"],
      ["/weddings", "description_none"],
    ]);
    expect(facts(found)?.rows[0]).toMatchObject({ text: "Drone | Rossi", detail: "We film", values: { page: "/reel" } });
  });

  it("leaves contact, legal, price, account and overview pages alone, and products, people and posts", () => {
    const plain = ["/contact", "/prices", "/about-us", "/privacy-policy", "/login", "/blog", "/it/contatti", "/es/aviso-legal", "/datenschutzerklaerung", "/shop/cap", "/team/ada", "/docs/setup", "/@ada", "/testing-page", "/thank-you", "/cookie-policy", "/tools/checker"];
    expect(plain.filter((path) => aboutTheBusiness(page(path), [home]))).toEqual([]);
    // An address nobody can read: its title says what it is.
    expect(aboutTheBusiness(page("/page-12", { title: "Contact us | Rossi" }), [home])).toBe(false);
    expect(["/wedding-videographer", "/team-building", "/corporate-events-rome", "/servizi/idraulico"].every((path) => aboutTheBusiness(page(path), [home]))).toBe(true);
    expect(weakTitles(site([home, ...plain.map((path) => page(path, { title: "Rossi", description: undefined }))]))).toBeNull();
  });

  it("says nothing about one plain title, one or two missing descriptions, noindex pages or empty shells", () => {
    expect(weakTitles(site([home, page("/drone", { title: "Drone | Rossi" }), page("/film")]))).toBeNull();
    expect(weakTitles(site([home, page("/a-page", { description: undefined }), page("/b-page", { description: undefined })]))).toBeNull();
    const weak = { title: "Drone | Rossi", description: undefined };
    expect(weakTitles(site([home, page("/a", { ...weak, words: 10 }), page("/b", { ...weak, words: 10 }), page("/c", { ...weak, head: `<meta name="robots" content="noindex">` })]))).toBeNull();
  });

  it("does not call translations duplicates, nor one page under two addresses", () => {
    const title = "Podcast production studio | Rossi";
    expect(weakTitles(site([home, page("/podcast", { title }), page("/it/podcast", { title }), page("/es/podcast", { title })]))).toBeNull();
    // No language in the address: the page's own language, or its named versions, tell.
    expect(weakTitles(site([home, page("/podcast", { title }), page("/podcast-it", { title, lang: "it" })]))).toBeNull();
    expect(weakTitles(site([home, page("/podcast", { title, head: `<link rel="alternate" hreflang="it" href="/podcast-2">` }), page("/podcast-2", { title })]))).toBeNull();
    const one = page("/podcast", { title });
    expect(weakTitles(site([home, one, { ...one, url: `${HOME}podcasts`, key: "rossi.test/podcasts", path: "/podcasts" }]))).toBeNull();
  });

  it("shows a translated page once, in the main language", () => {
    const pair = (en: string, it: string) => [page(en, { title: "Drone | Rossi", description: "x", head: `<link rel="alternate" hreflang="it" href="${it}">` }), page(it, { title: "Drone | Rossi", description: "y" })];
    const found = weakTitles(site([home, ...pair("/drone", "/it/drone"), page("/reel", { title: "Reel | Rossi" })]));
    expect(rows(found).map(([path]) => path)).toEqual(["/drone", "/reel"]);
  });

  it("names a homepage called Home, not one called after its business", () => {
    const others = [page("/drone", { title: "Drone | Rossi" })];
    expect(rows(weakTitles(site([page("/", { title: "Home | Rossi" }), ...others])))[0]).toEqual(["/", "title_home"]);
    expect(weakTitles(site([page("/", { title: "Rossi" }), ...others]))).toBeNull();
  });

  it("takes the business's name out of a title wherever it stands", () => {
    const brands = new Set(["imagestudio"]);
    expect(titleSays("Drone | Image Studio", brands)).toEqual(["drone"]);
    expect(titleSays("Image Studio: Reels Edit", brands)).toEqual(["reels", "edit"]);
    expect(titleSays("Drone Image Studio", brands)).toEqual(["drone"]);
    expect(titleSays("Wedding Photographer in Italy | Image Studio", brands)).toEqual(["wedding", "photographer", "italy"]);
  });

  it("is the same problem when one more page has a plain title", () => {
    const pages = [home, page("/drone", { title: "Drone | Rossi" }), page("/reel", { title: "Reel | Rossi" })];
    const [a, b] = [weakTitles(site(pages)), weakTitles(site([...pages, page("/aerial", { title: "Aerial | Rossi" })]))];
    expect([b?.evidenceKey, b?.pageUrl]).toEqual([a?.evidenceKey, a?.pageUrl]);
  });
});

describe("hidden_pages", () => {
  const MENU = ["/", "/weddings", "/films", "/social", "/music", "/contact", "/about", "/ads"];
  const main = (over: Record<string, Doc> = {}) => MENU.map((path) => page(path, { menu: MENU, footer: ["/privacy"], ...over[path] })).concat(page("/privacy", { menu: MENU }));
  const drone = page("/drone", { menu: MENU });
  const check = (pages: PageFacts[], over: Parameters<typeof site>[1] = {}) => hiddenPages(site(pages, { ...over, deep: { links: links(), ...over.deep } }));

  it("finds a service that only one or two pages lead to, and says how many were read", () => {
    const found = check([...main({ "/weddings": { body: list(["/drone"]) } }), drone]);
    expect(found).toMatchObject({ kind: "hidden_pages", pageUrl: HOME, evidenceKey: "hidden_pages" });
    expect(facts(found)?.confirm).toBe(true);
    expect(facts(found)?.rows).toEqual([{ text: drone.title, detail: "/drone", note: "hidden_one_link", values: { pages: 10, page: "/weddings" } }]);
    const two = check([...main({ "/weddings": { body: list(["/drone"]) }, "/films": { body: list(["/drone"]) } }), drone]);
    expect(facts(two)?.rows[0]).toMatchObject({ note: "hidden_two_links", values: { page: "/weddings", other: "/films" } });
    expect(rows(check([...main(), drone]))).toEqual([["/drone", "hidden_no_link"]]);
  });

  it("stays quiet for a page linked from the homepage, from a menu or footer anywhere, or from three pages", () => {
    const link = { body: list(["/drone"]) };
    expect(check([...main({ "/": link }), drone])).toBeNull();
    expect(check([...main({ "/ads": { menu: [...MENU, "/drone"] } }), drone])).toBeNull();
    expect(check([...main({ "/ads": { footer: ["/drone"] } }), drone])).toBeNull();
    expect(check([...main({ "/ads": link, "/films": link, "/music": link }), drone])).toBeNull();
  });

  it("stays quiet when the link goes over an old address, or its answer is not known", () => {
    const pages = [...main({ "/": { body: list(["/old-drone"]) } }), drone];
    expect(check(pages)).toBeNull();
    expect(check(pages, { deep: { links: links({ answered: ["rossi.test/old-drone"], leadsTo: { "rossi.test/old-drone": "rossi.test/drone" } }) } })).toBeNull();
    // Answered, and it leads somewhere else: now it may be said.
    expect(check(pages, { deep: { links: links({ answered: ["rossi.test/old-drone"], leadsTo: { "rossi.test/old-drone": "rossi.test/films" } }) } })).not.toBeNull();
  });

  it("stays quiet when a script makes the menu, or the homepage's code names the page", () => {
    const pages = [...main(), drone];
    expect(check(pages, { homepageHtml: null })).toBeNull();
    expect(check(pages, { homepageHtml: `<nav><button aria-haspopup="menu" aria-controls="m1">Services</button></nav>` })).toBeNull();
    expect(check(pages, { homepageHtml: `<div data-slides='["https:\\/\\/www.rossi.test\\/drone\\/"]'></div>` })).toBeNull();
    const few = MENU.slice(0, 3).map((path) => page(path, { menu: ["/weddings", "/films"] }));
    expect(check([...few, ...["/a-one", "/b-two", "/c-three"].map((path) => page(path)), drone])).toBeNull();
  });

  it("does not read a phone's menu button, a language or a search as a menu made by a script", () => {
    expect(menuNeedsScript(`<nav><button aria-expanded="false" aria-controls="x">Menu</button><button aria-haspopup="true">English</button><button aria-expanded="false"></button></nav>`)).toBe(false);
    expect(menuNeedsScript(`<nav><ul><li><a href="/s" aria-haspopup="true">Services</a><ul><li><a href="/s/one">One</a></li></ul></li></ul></nav>`)).toBe(false);
    expect(homepageNames(`<a href="/drones">`, "/drone")).toBe(false);
    expect(homepageNames(`open("/drone?x=1")`, "/drone/")).toBe(true);
  });

  it("leaves a page reached from its own overview, and pages that need no visitors", () => {
    const deep = page("/weddings/rome", { menu: MENU });
    expect(check([...main({ "/weddings": { body: list(["/weddings/rome"]) } }), deep])).toBeNull();
    const services = page("/our-services", { menu: MENU, body: list(["/drone"]) });
    expect(check([...main({ "/": { body: list(["/our-services"]) } }), services, drone])).toBeNull();
    expect(check([...main(), page("/terms", { menu: MENU }), page("/login", { menu: MENU }), page("/thin-page", { menu: MENU, words: 40 }), page("/secret-offer", { menu: MENU, head: `<meta name="robots" content="noindex">` })])).toBeNull();
  });

  it("needs enough of the website, in the homepage's language only", () => {
    const small = [...main().slice(0, 8), drone];
    expect(check(small, { deep: { complete: false } })).toBeNull();
    expect(check([...main(), drone], { deep: { complete: false } })).not.toBeNull();
    expect(check([...main(), drone], { deep: { links: undefined } })).toBeNull();
    // Italian pages are not missing from an English menu, and an Italian page's link does not count for an English one.
    expect(check([...main(), page("/it/drone", { lang: "it" })])).toBeNull();
    expect(rows(check([...main(), drone, page("/it/film", { lang: "it", menu: ["/drone"] })]))).toEqual([["/drone", "hidden_no_link"]]);
  });

  describe("the blog, whose articles may have a menu of their own", () => {
    const article = (n: number, doc: Doc = {}) => page(`/blog/a${n}`, { menu: MENU, ...doc });
    const withBlog = (articles: PageFacts[], index: PageFacts[] = [page("/blog", { menu: MENU })]) => ({ deep: { links: links({ blog: { state: "read" as const, index, articles } }) } });
    const own = { menu: [...MENU, "/drone"] };

    it("says so when only the articles' menu leads to the page", () => {
      const found = check([...main(), drone], withBlog([article(1, own), article(2, own), article(3, own)]));
      // Ten main pages, the blog's index and three articles.
      expect(facts(found)?.rows).toEqual([{ text: drone.title, detail: "/drone", note: "hidden_articles_only", values: { pages: 14 } }]);
      const one = check([...main({ "/weddings": { body: list(["/drone"]) } }), drone], withBlog([article(1, own), article(2, own)]));
      expect(facts(one)?.rows[0]).toMatchObject({ note: "hidden_one_link_and_articles", values: { pages: 13, page: "/weddings" } });
      const two = check([...main({ "/weddings": { body: list(["/drone"]) }, "/films": { body: list(["/drone"]) } }), drone], withBlog([article(1, own)]));
      expect(facts(two)?.rows[0]).toMatchObject({ note: "hidden_two_links_and_articles", values: { page: "/weddings", other: "/films" } });
    });

    it("stays quiet when an article's text or footer, the blog's index, or only some menus lead to it", () => {
      const pages = [...main(), drone];
      expect(check(pages, withBlog([article(1, { body: list(["/drone"]) }), article(2)]))).toBeNull();
      expect(check(pages, withBlog([article(1, { footer: ["/drone"] }), article(2)]))).toBeNull();
      expect(check(pages, withBlog([article(1, own), article(2)]))).toBeNull();
      expect(check(pages, withBlog([article(1, own)], [page("/blog", own)]))).toBeNull();
    });

    it("stays quiet when there is a blog and no article could be read", () => {
      const pages = [...main(), drone];
      const unread = { deep: { links: links({ blog: { state: "unread", index: [page("/blog")], articles: [] } }) } };
      expect(check(pages, unread)).toBeNull();
      expect(judgeHidden(site(pages, unread))).toBe(false);
      // Known from the sitemap, WordPress or the profile only: not seen on any page, so not read either.
      expect(check(pages, { blogUrl: `${HOME}blog` })).toBeNull();
      expect(check(pages, { posts: [`${HOME}blog/a1`] })).toBeNull();
      // Posts with an address like any page are among the main pages.
      expect(check([...pages, page("/a-post", { menu: MENU })], { posts: [`${HOME}a-post`] })).not.toBeNull();
    });

    it("needs no blog", () => {
      expect(rows(check([...main(), drone]))).toEqual([["/drone", "hidden_no_link"]]);
      expect(rows(check([...main(), drone], withBlog([article(1), article(2)])))).toEqual([["/drone", "hidden_no_link"]]);
    });
  });

  it("is judged gone only with every link answered", () => {
    const pages = main();
    expect(judgeHidden(site(pages, { deep: { links: links() } }))).toBe(true);
    expect(judgeHidden(site(pages, { deep: { links: links({ finished: false }) } }))).toBe(false);
    expect(judgeHidden(site(pages))).toBe(false);
  });
});

describe("broken_links", () => {
  const holder = (path: string, place: "menu" | "body" | "footer" = "body") => ({ url: new URL(path, HOME).toString(), key: `rossi.test${path}`, path, place, text: `Words on ${path}` });
  const broken = (path: string, holders: BrokenLink["holders"]): BrokenLink => ({ url: new URL(path, HOME).toString(), key: `rossi.test${path}`, status: 404, holders });
  const pages = [page("/"), page("/film"), page("/ads")];
  const check = (list: BrokenLink[], statuses?: { url: string; statusCode: number }[]) => brokenLinks(site(pages, { deep: { links: links({ broken: list }) }, statuses }));

  it("shows the link's words, the page that holds it and where it leads", () => {
    const found = check([broken("/gone", [holder("/film")]), broken("/lost", [holder("/film"), holder("/ads")])]);
    expect(found).toMatchObject({ pageUrl: `${HOME}film`, evidenceKey: "broken_links:rossi.test/film" });
    expect(facts(found)).toMatchObject({ confirm: false, total: 2 });
    expect(facts(found)?.rows).toEqual([
      { text: "Words on /film", note: "broken_link_more", values: { page: "/film", target: "/lost", count: 1 } },
      { text: "Words on /film", note: "broken_link", values: { page: "/film", target: "/gone" } },
    ]);
    expect(found!.weight).toBeLessThan(80);
  });

  it("weighs more on the homepage or in a menu that repeats", () => {
    expect(check([broken("/gone", [holder("/")])])?.weight).toBe(82);
    expect(check([broken("/gone", ["/film", "/ads", "/c"].map((path) => holder(path, "menu")))])?.weight).toBe(82);
    expect(check([broken("/gone", [holder("/film", "menu")])])!.weight).toBeLessThan(80);
  });

  it("leaves an address to the basic check that shows it already, and is not called solved then", () => {
    const list = [broken("/gone", [holder("/film")])];
    expect(check(list, [{ url: "http://rossi.test/gone/", statusCode: 404 }])).toBeNull();
    expect(check(list, [{ url: `${HOME}gone`, statusCode: 403 }])).not.toBeNull();
    expect(judgeBroken(site(pages, { deep: { links: links({ broken: list }) } }))).toBe(false);
    expect(judgeBroken(site(pages, { deep: { links: links() } }))).toBe(true);
    expect(judgeBroken(site(pages, { deep: { links: links({ finished: false }) } }))).toBe(false);
    expect(judgeBroken(site(pages))).toBe(false);
  });

  it("is the same problem when one more link breaks elsewhere", () => {
    const two = [broken("/gone", [holder("/film")]), broken("/lost", [holder("/film")])];
    const [a, b] = [check(two), check([broken("/a-first", [holder("/ads")]), ...two])];
    expect([b?.evidenceKey, b?.pageUrl]).toEqual([a?.evidenceKey, a?.pageUrl]);
  });
});

describe("collectStep1", () => {
  const ALL = new Set<string>(STEP1_KINDS);
  const input = (pages: PageFacts[], kinds: ReadonlySet<string> = ALL): CollectInput => ({ websiteId: "w", homepageUrl: HOME, pages, complete: true, sitemapPages: [], kinds, now: new Date() });
  const NOT_FOUND = "<html><head><title>Page not found</title></head><body><h1>404</h1><p>This page does not exist.</p></body></html>";
  /** path -> the answers, one after the other; the last one stays. */
  const server = (answers: Record<string, (number | { status: number; html?: string; url?: string } | null)[]>) => {
    const asked: string[] = [];
    const ask: Ask = async (url, method) => {
      const { pathname, search } = new URL(url);
      const path = pathname + search;
      asked.push(`${method} ${path}`);
      const queue = answers[path];
      if (!queue) return { url, status: 200, html: method === "GET" ? html({ title: path }) : "" };
      const answer = queue.length > 1 ? queue.shift()! : queue[0];
      if (answer === null) return null;
      const full = typeof answer === "number" ? { status: answer } : answer;
      return { url: full.url ?? url, status: full.status, html: method === "HEAD" ? "" : full.html ?? (full.status === 404 || full.status === 410 ? NOT_FOUND : "") };
    };
    return { ask, asked };
  };
  const run = async (pages: PageFacts[], ask: Ask, options: { ms?: number; limit?: number } = {}, kinds = ALL) => (await collectStep1(input(pages, kinds), { ask, pauseMs: 0, ...options })).links!;
  const home = (body: string) => page("/", { body });
  /** Without the blog's sample, which hidden_pages alone needs. */
  const LINKS_ONLY = new Set(["broken_links"]);

  it("does nothing when neither kind is wanted", async () => {
    const { ask, asked } = server({});
    expect(await collectStep1(input([home(list(["/x"]))], new Set(["weak_titles", "other"])), { ask })).toEqual({});
    expect(asked).toEqual([]);
  });

  it("counts only what is gone twice", async () => {
    const codes = { "/gone": [404], "/gone-410": [410], "/back": [404, 200], "/refused": [403], "/private": [401], "/busy": [429], "/down": [500], "/down-then": [404, 503], "/silent": [null] };
    const { ask, asked } = server(codes as never);
    const found = await run([home(list([...Object.keys(codes), "/fine"]))], ask);
    expect(found.broken.map(({ key, status }) => [key, status])).toEqual([["rossi.test/gone", 404], ["rossi.test/gone-410", 410]]);
    expect(found.broken[0].holders).toEqual([{ url: HOME, key: "rossi.test/", path: "/", place: "body", text: "Go /gone" }]);
    expect(asked.filter((line) => line === "GET /gone")).toHaveLength(2);
    // Something did not answer: nothing may be called solved.
    expect(found.finished).toBe(false);
  });

  it("asks shortly for posts and files, and in full when the server refuses the short question", async () => {
    const { ask, asked } = server({ "/blog/a": [200], "/price.pdf": [405, 200], "/blog/b": [404, 200] });
    const found = await run([home(list(["/blog/a", "/price.pdf", "/blog/b"]))], ask, {}, LINKS_ONLY);
    expect(asked.sort()).toEqual(["GET /blog/b", "GET /price.pdf", "HEAD /blog/a", "HEAD /blog/b", "HEAD /price.pdf"]);
    expect(found).toMatchObject({ broken: [], finished: true, checked: 3 });
  });

  it("never asks for a cart, a logout, hidden email addresses, other websites or pages already read", async () => {
    const { ask, asked } = server({});
    await run([home(`${list(["/?add-to-cart=3", "/logout", "/wp-admin/x", "/cdn-cgi/l/email-protection", "https://other.test/x", "/film?utm_source=a", "/{{slug}}", "/my-account/orders"])}<a href="/no-words"></a>`), page("/film")], ask);
    expect(asked).toEqual([]);
  });

  it("does not believe an error that shows a page, and knows the website's own error page", async () => {
    const real = html({ title: "Villa in Rome", words: 300 });
    const lost = html({ title: "Lost in the woods", words: 30 });
    const app = `<html><head><title>App</title></head><body><div id="root"></div><script src="/a.js"></script></body></html>`;
    const { ask } = server({ "/villa": [{ status: 404, html: real }], "/app": [{ status: 404, html: app }], "/woods": [{ status: 404, html: lost }], "/page-that-cannot-exist-7f3a91": [{ status: 404, html: lost }], "/empty": [{ status: 404, html: "<html><body></body></html>" }] });
    const found = await run([home(list(["/villa", "/app", "/woods", "/empty"]))], ask);
    expect(found.broken.map(({ key }) => key)).toEqual(["rossi.test/empty", "rossi.test/woods"]);
  });

  it("reads the pages it finds, for their links, and keeps where an old address leads", async () => {
    const { ask } = server({ "/es/film": [{ status: 200, html: html({ title: "Film", lang: "es", body: list(["/es/gone"]) }) }], "/es/gone": [404], "/old": [{ status: 200, html: html({}), url: `${HOME}new` }], "/?page_id=7": [{ status: 200, html: html({}), url: `${HOME}seven` }] });
    const found = await run([home(list(["/es/film", "/old", "/?page_id=7"]))], ask);
    expect(found.broken.map(({ key, holders }) => [key, holders[0].path])).toEqual([["rossi.test/es/gone", "/es/film"]]);
    expect(found.leadsTo).toEqual({ "rossi.test/old": "rossi.test/new", "rossi.test/?7": "rossi.test/seven" });
    expect(found.pages.map((item) => item.path).sort()).toEqual(["/es/film", "/new", "/seven"]);
  });

  describe("the blog's sample", () => {
    const blogHome = home(list(["/blog", "/blog/a1", "/blog/category/x", "/blog/page/2", "/blog/photo.jpg", "/it/blog/uno", "/cart"]));
    const index = { status: 200, html: html({ title: "Blog", body: list(["/blog/a2", "/blog/a3", "/blog/a4", "/blog/a5"]) }) };
    const post = { status: 200, html: html({ title: "Post", menu: ["/drone"], body: list(["/blog/gone"]) }) };
    const posts = { "/blog/a1": [post], "/blog/a2": [post], "/blog/a3": [post], "/blog/a4": [post], "/blog/a5": [post] };

    it("reads the index and three articles of the same language, for this rule only", async () => {
      const { ask, asked } = server({ "/blog": [index], ...posts, "/blog/gone": [404] });
      const found = await run([blogHome], ask);
      expect(found.blog.state).toBe("read");
      expect(found.blog.index.map((item) => item.path)).toEqual(["/blog"]);
      expect(found.blog.articles.map((item) => item.path)).toEqual(["/blog/a1", "/blog/a5", "/blog/a3"]);
      expect(asked.slice(0, 4)).toEqual(["GET /blog", "GET /blog/a1", "GET /blog/a5", "GET /blog/a3"]);
      expect(asked.join(" ")).not.toMatch(/cart|GET \/blog\/(category|page|photo)/);
      // The articles are no main pages, and their links are not the link check's business.
      expect(found.pages.map((item) => item.path)).toEqual(["/drone"]);
      expect(found.broken).toEqual([]);
    });

    it("says when no article could be opened, after six tries", async () => {
      const { ask, asked } = server({ "/blog": [index], ...Object.fromEntries(Object.keys(posts).map((path) => [path, [403]])) });
      expect((await run([blogHome], ask)).blog).toMatchObject({ state: "unread", articles: [] });
      expect(asked.filter((line) => /^GET \/blog\/a/.test(line)).length).toBeLessThanOrEqual(12);
    });

    it("opens nothing without a blog, or when only broken links are wanted", async () => {
      const none = server({});
      expect((await run([home(list(["/film"]))], none.ask)).blog.state).toBe("none");
      const { ask, asked } = server({ "/blog": [index], ...posts });
      const { links: found } = await collectStep1(input([blogHome], new Set(["broken_links"])), { ask, pauseMs: 0 });
      expect(found?.blog.state).toBe("none");
      expect(asked).not.toContain("GET /blog");
    });
  });

  it("stops at its limits: addresses, time, at most four at once", async () => {
    const many = [home(list(Array.from({ length: 30 }, (_, i) => `/blog/p${i}`)))];
    const { ask, asked } = server({});
    expect(await run(many, ask, { limit: 10 }, LINKS_ONLY)).toMatchObject({ checked: 10, finished: true });
    expect(asked).toHaveLength(10);

    let now = 0;
    let most = 0;
    const slow: Ask = async (url) => {
      most = Math.max(most, (now += 1));
      await new Promise((resolve) => setTimeout(resolve, 40));
      now -= 1;
      return { url, status: 200, html: "" };
    };
    const started = Date.now();
    const cut = await run(many, slow, { ms: 150 }, LINKS_ONLY);
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(cut.finished).toBe(false);
    expect(cut.checked).toBeLessThan(30);
    expect(most).toBeLessThanOrEqual(4);
  });

  it("believes none when most of the website answers gone, and never throws", async () => {
    const paths = Array.from({ length: 12 }, (_, i) => `/p${i}`);
    const wall = server(Object.fromEntries(paths.map((path) => [path, [404]])));
    expect(await run([home(list(paths))], wall.ask)).toMatchObject({ broken: [], finished: false });
    const failing = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await run([home(list(["/x"]))], failing)).toMatchObject({ broken: [], finished: false });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await collectStep1(input([]), { ask: failing })).toEqual({});
    vi.restoreAllMocks();
  });
});

describe("the words", () => {
  const holes = (template: string) => [...new Set(template.match(/\{\w+\}/g) ?? [])].sort();

  it("has the same notes with the same values in six languages, in the right number of forms", () => {
    const { en } = STEP1_COPY;
    for (const locale of LOCALES) {
      const copy = STEP1_COPY[locale];
      expect(Object.keys(copy.kinds).sort(), locale).toEqual([...STEP1_KINDS].sort());
      expect(Object.keys(copy.titles).sort(), locale).toEqual([...STEP1_KINDS].sort());
      expect(Object.keys(copy.notes), locale).toEqual(Object.keys(en.notes));
      for (const [key, template] of Object.entries(copy.notes)) {
        const forms = template.split("|");
        expect(forms.length, `${locale} ${key}`).toBe(en.notes[key].includes("|") ? (locale === "ro" ? 3 : 2) : 1);
        for (const form of forms) expect(holes(form), `${locale} ${key}`).toEqual(holes(en.notes[key]));
      }
      expect(JSON.stringify(copy), locale).not.toMatch(/audit|score|\bSEO\b|\bH1\b|hreflang|crawl|—|[şţ]/i);
    }
  });

  it("has every note the rules use, and tells the AI step about every kind", () => {
    const base = ["title_same", "description_same", "title_general_description_same"];
    const used = ["title_home", "title_general", "title_general_no_description", ...base, ...base.map((key) => `${key}_more`), "description_none", "hidden_no_link", "hidden_one_link", "hidden_two_links", "hidden_articles_only", "hidden_one_link_and_articles", "hidden_two_links_and_articles", "broken_link", "broken_link_more"];
    expect(Object.keys(STEP1_COPY.en.notes).sort()).toEqual([...used].sort());
    for (const kind of STEP1_KINDS) {
      expect(STEP1_NOTES[kind]?.write, kind).toBeTruthy();
      expect(STEP1_JUDGE[kind], kind).toBeTypeOf("function");
    }
    expect(STEP1_NOTES.weak_titles?.check && STEP1_NOTES.hidden_pages?.check).toBeTruthy();
  });
});
