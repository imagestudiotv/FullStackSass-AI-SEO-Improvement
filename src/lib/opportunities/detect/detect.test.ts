import { describe, expect, it } from "vitest";

import { DEFAULT_BRAND, extractBrand, normalizeHex, readableOn } from "./brand";
import { readHomepage } from "./homepage";
import { canJudge, detectFindings, isFelt, SLOW_LCP_MS, sitePages, STALE_BLOG_DAYS, type SiteSnapshot } from "./rules";

/** Website improvement opportunities: the rules on small, made-up homepages (no real sites). */

const URL_ = "https://www.example-dental.test/";
const NOW = new Date("2026-12-12T08:00:00Z");
const DAY = 86_400_000;

/** A complete homepage: every rule stays quiet. */
const GOOD = `<!doctype html><html lang="en"><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="alternate" hreflang="en" href="https://www.example-dental.test/">
<link rel="alternate" hreflang="es" href="https://www.example-dental.test/es/">
<meta name="theme-color" content="#0f766e">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&display=swap" rel="stylesheet">
<style>:root{--brand-primary:#0f766e;--brand-accent:#f59e0b} body{font-size:16px}</style>
<script type="application/ld+json">{"@type":"FAQPage"}</script>
</head><body>
<header><img class="site-logo" src="/logo.png" alt="Example Dental"><a href="/blog/">Blog</a><a href="/services/implants">Implants</a><a href="/services/whitening">Whitening</a></header>
<h1>Gentle dentistry in the city centre</h1>
<a href="https://calendly.com/example/visit">Book an appointment</a>
<section class="testimonials"><h2>What our patients say</h2></section>
<form class="wpcf7-form"><input name="your-name"><input type="email" name="your-email"><textarea name="msg"></textarea></form>
<a href="tel:+390000000">Call us</a>
</body></html>`;

/** A bare page: no contact, no booking, no reviews, no FAQ, no viewport, no blog. */
const BARE = `<html lang="en"><head><style>body { width: 980px; font-size: 11px }</style></head>
<body><h1>Example Dental</h1><p>We do implants and whitening.</p><a href="/about">About</a></body></html>`;

function snapshot(overrides: Partial<SiteSnapshot> = {}): SiteSnapshot {
  return {
    homepageUrl: URL_,
    homepageHtml: GOOD,
    website: { industry: "Dental clinic", description: "A family dentist", country: "GB", language: "en", siteLanguages: ["en", "es"], services: [], blogUrl: null },
    pages: [],
    posts: [{ url: `${URL_}blog/a`, publishedAt: new Date(NOW.getTime() - 10 * DAY) }],
    sitemap: [],
    coverage: { read: 12, complete: true, knownUrls: [] },
    pageSpeed: null,
    mobileRender: null,
    now: NOW,
    ...overrides,
  };
}

describe("readHomepage", () => {
  it("reads a complete homepage", () => {
    const facts = readHomepage(GOOD, URL_);
    expect(facts.lang).toBe("en");
    expect(facts.hreflangs).toEqual(["en", "es"]);
    expect(facts.viewport).toContain("device-width");
    expect(facts.contactForm).toBe(true);
    expect(facts.phoneLinks).toBe(1);
    expect(facts.booking).toBe(true);
    expect(facts.bookingProvider).toBe("Calendly");
    expect(facts.testimonials).toBe(true);
    expect(facts.faq).toBe(true);
    expect(facts.blogLink).toBe(`${URL_}blog/`);
    expect(facts.internalLinks).toContain(`${URL_}services/implants`);
    expect(facts.tinyTextPx).toBeNull();
    expect(facts.fixedWidthPx).toBeNull();
  });

  it("reads a bare homepage", () => {
    const facts = readHomepage(BARE, URL_);
    expect(facts.viewport).toBeNull();
    expect(facts.forms).toBe(0);
    expect(facts.contactForm).toBe(false);
    expect(facts.booking).toBe(false);
    expect(facts.testimonials).toBe(false);
    expect(facts.faq).toBe(false);
    expect(facts.blogLink).toBeNull();
    expect(facts.fixedWidthPx).toBe(980);
    expect(facts.tinyTextPx).toBe(11);
  });

  it("judges the whole page's text and width, not one caption, a max-width, print, or the rem trick", () => {
    const facts = (css: string) => {
      const { tinyTextPx, fixedWidthPx } = readHomepage(`<html><head><style>${css}</style></head><body>Hi</body></html>`, URL_);
      return [tinyTextPx, fixedWidthPx];
    };
    for (const fine of [
      ".card p { font-size: 9px } .label{font-size:8px}",
      "html{font-size:10px} body{font-size:1.6rem}",
      "body{font-size:10px} p{font-size:16px}",
      "body{max-width:1140px;margin:auto} .container{max-width:1200px}",
      ".container{width:1170px;max-width:100%}",
      "@media print{body{font-size:9px;width:980px}} @media (min-width:1200px){.row{margin:0}.container{width:1170px}}",
      "/* body{font-size:9px} */ .header .container{width:1170px}",
    ]) {
      expect(facts(fine), fine).toEqual([null, null]);
    }
    expect(facts("@font-face{font-family:A;src:url(a)} html, body{font-size:11px;width:980px}")).toEqual([11, 980]);
    expect(facts("p{font-size:10px} #wrapper{min-width:1024px}")).toEqual([10, 1024]);
  });

  it("does not take a 'preview' class for reviews, nor a search box for a contact form", () => {
    const facts = readHomepage(`<html><body><div class="image-preview"></div><form role="search"><input name="s"></form></body></html>`, URL_);
    expect(facts.testimonials).toBe(false);
    expect(facts.contactForm).toBe(false);
    expect(facts.newsletter).toBe(false);
  });

  it("finds a newsletter form, WhatsApp and booking words in other languages", () => {
    const facts = readHomepage(
      `<html lang="it"><body><form class="mc4wp-form"><input type="email" name="EMAIL"><button>Iscriviti</button></form><a href="https://wa.me/390000">WhatsApp</a><a href="/prenota">Prenota ora</a></body></html>`,
      "https://example.test/",
    );
    expect(facts.newsletter).toBe(true);
    expect(facts.whatsapp).toBe(true);
    expect(facts.booking).toBe(true);
  });
});

describe("extractBrand", () => {
  it("takes the theme colour, the Google font and the logo", () => {
    const brand = extractBrand(GOOD, URL_, "Example Dental");
    expect(brand.primary).toBe("#0f766e");
    expect(brand.font).toContain("Playfair Display");
    expect(brand.logoUrl).toBe(`${URL_}logo.png`);
    expect(brand.name).toBe("Example Dental");
  });

  it("a page without colours of its own is black and white, never RepGet's orange", () => {
    const brand = extractBrand("<html><body>Hi</body></html>", URL_, null);
    expect(brand.primary).toBe("#111111");
    expect(brand.primary).not.toBe(DEFAULT_BRAND.primary);
  });

  it("skips Elementor's and WordPress's default colours and icon fonts (imagestudio.com, 14 Dec 2026)", () => {
    const html = `<html><head><style>
      :root{--wp--preset--color--vivid-red:#cf2e2e;--wp--preset--color--luminous-vivid-orange:#ff6900;--wp--preset--color--vivid-cyan-blue:#0693e3}
      .elementor-kit-5{--e-global-color-primary:#6EC1E4;--e-global-color-secondary:#54595F;--e-global-color-text:#7A7A7A;--e-global-color-accent:#61CE70}
      @font-face{font-family:WooCommerce;src:url(x.woff)} @font-face{font-family:'Font Awesome 5 Free';src:url(y.woff)}
      h1,h2{font-family:WooCommerce} h3{font-family:Astra} body{font-family:'Montserrat',sans-serif;color:#000}
    </style></head><body><a style="background:#000;color:#fff">Book</a></body></html>`;
    const brand = extractBrand(html, URL_, "Image Studio");
    expect(brand.primary).toBe("#111111");
    expect(brand.font).toContain("Montserrat");
    expect(brand.headingFont).not.toMatch(/WooCommerce|Awesome|Astra/);
  });

  it("still takes a real brand colour on a WordPress site", () => {
    const html = `<html><head><style>:root{--wp--preset--color--vivid-red:#cf2e2e;--e-global-color-primary:#6EC1E4}
      .btn{background:#0f766e}.cta{color:#0f766e}a{color:#0f766e}</style></head><body></body></html>`;
    expect(extractBrand(html, URL_, null).primary).toBe("#0f766e");
  });

  it("normalises colours and picks readable text", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("red; background:url(x)")).toBeNull();
    expect(readableOn("#000000")).toBe("#ffffff");
    expect(readableOn("#ffffff")).not.toBe("#ffffff");
  });
});

describe("detectFindings", () => {
  it("finds nothing on a complete website", () => {
    expect(detectFindings(snapshot())).toEqual([]);
  });

  it("finds the bare homepage's problems, strongest first, without lead capture next to no contact", () => {
    const findings = detectFindings(snapshot({ homepageHtml: BARE, posts: [] }));
    const kinds = findings.map((finding) => finding.kind);
    expect(kinds).toEqual(expect.arrayContaining(["no_blog", "no_contact", "no_booking", "no_testimonials", "no_faq", "mobile_issues"]));
    expect(kinds).not.toContain("no_lead_capture");
    expect(kinds[0]).toBe("no_contact");
    const weights = findings.map((finding) => finding.weight);
    expect([...weights].sort((a, b) => b - a)).toEqual(weights);
    const mobile = findings.find((finding) => finding.kind === "mobile_issues");
    expect(mobile?.evidence.problems).toEqual(expect.arrayContaining(["no_viewport", "fixed_width", "tiny_text"]));
  });

  it("stays quiet on the HTML rules when the homepage could not be read", () => {
    const findings = detectFindings(snapshot({ homepageHtml: null, posts: [] }));
    expect(findings.map((finding) => finding.kind)).toEqual([]);
  });

  it("finds a blog nobody wrote in for three months, keyed by the last post", () => {
    const last = new Date(NOW.getTime() - (STALE_BLOG_DAYS + 30) * DAY);
    const [finding] = detectFindings(snapshot({ posts: [{ url: `${URL_}blog/old`, publishedAt: last }] }));
    expect(finding.kind).toBe("stale_blog");
    expect(finding.evidenceKey).toBe(`stale_blog:${last.toISOString().slice(0, 10)}`);
  });

  it("offers a booking tool only to businesses people book with", () => {
    const html = GOOD.replace(/<a href="https:\/\/calendly[^<]*<\/a>/, "");
    expect(detectFindings(snapshot({ homepageHtml: html })).map((f) => f.kind)).toContain("no_booking");
    const shop = snapshot({ homepageHtml: html, website: { ...snapshot().website, industry: "Hardware wholesaler", description: "Screws and bolts" } });
    expect(detectFindings(shop).map((f) => f.kind)).not.toContain("no_booking");
  });

  it("suggests a second language for a tourism business with one language", () => {
    const html = GOOD.replace(/<link rel="alternate"[^>]*>/g, "").replace('lang="en"', 'lang="it"');
    const site = snapshot({ homepageHtml: html, website: { ...snapshot().website, industry: "Agriturismo and winery", country: "IT", language: "it", siteLanguages: ["it"] } });
    const finding = detectFindings(site).find((f) => f.kind === "single_language");
    expect(finding?.evidence.suggestedLanguage).toBe("en");
  });

  it("finds a slow phone page from PageSpeed, broken pages and services without a page", () => {
    const findings = detectFindings(
      snapshot({
        pageSpeed: { fcpMs: 3500, lcpMs: SLOW_LCP_MS + 2500, cls: 0.1, tbtMs: 400, speedIndexMs: 5000, performance: 40 },
        pages: [
          { url: `${URL_}old-offer`, title: null, h1: null, statusCode: 404 },
          { url: `${URL_}services/implants`, title: "Implants", h1: "Implants", statusCode: 200 },
        ],
        website: { ...snapshot().website, services: ["Implants", "Whitening", "Invisible braces", "Root canal therapy"] },
      }),
    );
    const byKind = new Map(findings.map((finding) => [finding.kind, finding]));
    expect(byKind.get("slow_mobile")?.evidence.mainContentInSeconds).toBe(6.5);
    expect(byKind.get("broken_pages")?.pageUrl).toBe(`${URL_}old-offer`);
    expect(byKind.get("missing_service_pages")?.evidence.services).toEqual(["Invisible braces", "Root canal therapy"]);
  });
});

describe("what is missing, with only part of the website read (15 Dec)", () => {
  const MISSING = ["no_blog", "no_contact", "no_faq", "missing_service_pages"];
  const kinds = (overrides: Partial<SiteSnapshot>) => detectFindings(snapshot({ posts: [], homepageHtml: BARE, website: { ...snapshot().website, services: ["Invisible braces", "Root canal therapy"] }, ...overrides })).map((finding) => finding.kind);
  const at = (...paths: string[]) => paths.map((path) => ({ url: URL_ + path, title: null, h1: null, statusCode: 200 }));

  it("says nothing is missing when the pages could not be read, or too few were", () => {
    for (const coverage of [
      { read: 0, complete: false, knownUrls: [] },
      { read: 2, complete: false, knownUrls: [] },
      { read: 1, complete: true, knownUrls: [] },
    ]) {
      expect(kinds({ coverage }).filter((kind) => MISSING.includes(kind))).toEqual([]);
    }
    // The homepage itself was read: what it lacks is still found.
    expect(kinds({ coverage: { read: 0, complete: false, knownUrls: [] } })).toContain("mobile_issues");
  });

  it("judges a real one-page website by its homepage", () => {
    const html = BARE.replace("</body>", `<p>${"We look after your teeth. ".repeat(40)}</p></body>`).replace('<a href="/about">About</a>', "");
    const found = kinds({ homepageHtml: html, coverage: { read: 1, complete: true, knownUrls: [] }, pages: at("") });
    expect(found).toEqual(expect.arrayContaining(["no_blog", "no_contact", "no_faq"]));
    expect(found).not.toContain("missing_service_pages");
  });

  it("does not say a service has no page after a check that stopped at its page limit", () => {
    const pages = at("", "about", "team", "prices");
    expect(kinds({ pages, coverage: { read: 10, complete: false, knownUrls: [] } })).not.toContain("missing_service_pages");
    expect(kinds({ pages, coverage: { read: 4, complete: true, knownUrls: [] } })).toContain("missing_service_pages");
  });

  it("takes the sitemap and the links for evidence too", () => {
    const found = kinds({ coverage: { read: 10, complete: true, knownUrls: ["blog", "faq", "braces", "root-canal", "book-online"].map((path) => URL_ + path) } });
    for (const kind of ["no_blog", "no_faq", "missing_service_pages", "no_booking"]) expect(found).not.toContain(kind);
  });

  it("a blog post about a service is not the service's page", () => {
    expect(kinds({ coverage: { read: 4, complete: true, knownUrls: ["blog/invisible-braces", "blog/root-canal-therapy", "prices", "team"].map((path) => URL_ + path) } })).toContain("missing_service_pages");
  });

  // The first samples told imagestudio.com that six services had no page. All six had one.
  const STUDIO: [string, string][] = [
    ["wedding", "Wedding Photographer & Videographer in Italy | Image Studio"],
    ["commercial", "Commercial Video Production & Brand Films | Image Studio"],
    ["music-video", "Music Video Director & Production | Image Studio"],
    ["film-production", "Film Production Company | Cinematic Video | Image Studio"],
    ["drone", "Drone | Image Studio"],
    ["ai-production", "AI Video Production & Content for Brands | Image Studio"],
  ];
  const STUDIO_SERVICES = ["Wedding photography and films", "Commercial production and campaigns", "Music videos", "Film production and documentaries", "Drone cinematography", "AI-assisted creative production"];

  it("never says a service has no page when a page shares a real word with it, read or not (imagestudio.com)", () => {
    const website = { ...snapshot().website, services: STUDIO_SERVICES };
    const read = STUDIO.map(([path, title]) => ({ url: URL_ + path, title, h1: null, statusCode: 200 }));
    expect(kinds({ website, pages: read })).not.toContain("missing_service_pages");
    expect(kinds({ website, pages: read.map((page) => ({ ...page, title: null, statusCode: 403 })) })).not.toContain("missing_service_pages");
    expect(kinds({ website, pages: at("about"), coverage: { read: 1, complete: true, knownUrls: STUDIO.map(([path]) => URL_ + path) } })).not.toContain("missing_service_pages");
    // Services that really have none are still named, and only those.
    const without = detectFindings(snapshot({ website: { ...website, services: ["Drone footage", "Podcast editing", "Film production"] }, pages: [...at("about", "team"), ...read.filter((page) => !/drone/.test(page.url))] }));
    expect(without.find((finding) => finding.kind === "missing_service_pages")?.evidence.services).toEqual(["Drone footage", "Podcast editing"]);
  });

  it("the homepage, the blog and the word 'services' are not a service's page; plurals are", () => {
    const pages = [{ url: URL_, title: "Invisible braces and root canal therapy", h1: null, statusCode: 200 }, ...at("services", "about", "blog/invisible-braces")];
    expect(kinds({ pages })).toContain("missing_service_pages");
    const website = { ...snapshot().website, services: ["Impianti dentali", "Cleaning services", "Crowns"] };
    const found = (...paths: string[]) => detectFindings(snapshot({ website, pages: at("about", "services", ...paths) })).find((finding) => finding.kind === "missing_service_pages")?.evidence.services;
    expect(found()).toEqual(["Impianti dentali", "Cleaning services", "Crowns"]);
    expect(found("impianto")).toEqual(["Cleaning services", "Crowns"]);
    expect(found("impianto", "crown")).toBeUndefined();
  });

  it("gives the AI step the website's own pages, read ones with their title", () => {
    const site = snapshot({ pages: [...at("", "blog/a"), { url: `${URL_}implants/`, title: "Implants", h1: "Dental implants", statusCode: 200 }], coverage: { read: 3, complete: true, knownUrls: [`${URL_}team`, `${URL_}implants`] } });
    const pages = sitePages(site);
    expect(pages[0]).toEqual({ path: "/implants", title: "Implants - Dental implants" });
    expect(pages).toContainEqual({ path: "/team", title: null });
    expect(pages.filter((page) => page.path === "/implants")).toHaveLength(1);
    expect(pages.some((page) => page.path === "/" || page.path.startsWith("/blog/a"))).toBe(false);
  });

  it("an empty shell that a script fills in says nothing", () => {
    expect(kinds({ homepageHtml: '<html><body><div id="root"></div></body></html>' })).toEqual([]);
  });

  it("canJudge tells a quiet rule from a solved problem", () => {
    const few = snapshot({ coverage: { read: 1, complete: false, knownUrls: [] } });
    for (const kind of MISSING) expect(canJudge(kind, few)).toBe(false);
    expect(canJudge("no_testimonials", few)).toBe(true);
    expect(canJudge("broken_pages", snapshot({ coverage: { read: 0, complete: false, knownUrls: [] } }))).toBe(false);
    expect(canJudge("no_faq", snapshot())).toBe(true);
    expect(canJudge("no_faq", snapshot({ homepageHtml: null }))).toBe(false);
  });
});

describe("which fault is offered first (Daniel, 15 Dec: one a business owner feels)", () => {
  const speed = (lcpMs: number) => ({ fcpMs: 2000, lcpMs, cls: 0, tbtMs: 100, speedIndexMs: 4000, performance: 40 });
  const status = (statusCode: number, ...paths: string[]) => paths.map((path) => ({ url: URL_ + path, title: null, h1: null, statusCode }));
  const SERVICES = { ...snapshot().website, services: ["Invisible braces", "Root canal therapy"] };
  /** A good homepage whose services have no page: what every first scan found. */
  const order = ({ pages = [], ...overrides }: Partial<SiteSnapshot>) =>
    detectFindings(snapshot({ website: SERVICES, pages: [...status(200, "about", "team"), ...pages], ...overrides })).map((finding) => finding.kind);
  const NO_VIEWPORT = GOOD.replace(/<meta name="viewport"[^>]*>/, "");
  const NO_CONTACT = GOOD.replace(/<form[\s\S]*?<\/form>/, "").replace(/<a href="tel:[^<]*<\/a>/, "");
  const NO_BOOKING = GOOD.replace(/<a href="https:\/\/calendly[^<]*<\/a>/, "");

  it("keeps every problem, with services without a page after whatever is felt", () => {
    expect(order({})).toEqual(["missing_service_pages"]);
    expect(order({ posts: [], homepageHtml: GOOD.replace('<a href="/blog/">Blog</a>', "") })).toEqual(["no_blog", "missing_service_pages"]);
    expect(order({ pageSpeed: speed(5000) })).toEqual(["slow_mobile", "missing_service_pages"]);
    for (const felt of [{ pageSpeed: speed(7000) }, { pages: status(404, "old-offer") }, { homepageHtml: NO_VIEWPORT }, { homepageHtml: NO_CONTACT }, { homepageHtml: NO_BOOKING }]) {
      expect(order(felt).at(-1)).toBe("missing_service_pages");
      expect(order(felt).length).toBeGreaterThan(1);
    }
  });

  it("puts the felt ones in a fixed order", () => {
    expect(order({ pageSpeed: speed(7000), pages: status(404, "old-offer"), homepageHtml: NO_VIEWPORT.replace(/<a href="https:\/\/calendly[^<]*<\/a>/, "") })).toEqual(["slow_mobile", "mobile_issues", "no_booking", "broken_pages", "missing_service_pages"]);
    expect(order({ pageSpeed: speed(7000), homepageHtml: NO_CONTACT })[0]).toBe("no_contact");
    // Many broken pages come before one slow page.
    expect(order({ pageSpeed: speed(7000), pages: status(404, "a", "b", "c", "d", "e") })).toEqual(["broken_pages", "slow_mobile", "missing_service_pages"]);
  });

  it("needs solid evidence: another way to contact, or a refusal to a robot, is not felt", () => {
    const contact = (html: string, knownUrls: string[] = []) => detectFindings(snapshot({ homepageHtml: html, coverage: { read: 12, complete: true, knownUrls } })).find((finding) => finding.kind === "no_contact");
    const felt = (finding: ReturnType<typeof contact>) => Boolean(finding && isFelt(finding));
    expect(felt(contact(NO_CONTACT))).toBe(true);
    expect(felt(contact(NO_CONTACT.replace("</body>", '<a href="mailto:hello@example.test">Write to us</a></body>')))).toBe(false);
    expect(felt(contact(NO_CONTACT.replace("</body>", "<p>Call us: (020) 7946 0000</p></body>")))).toBe(false);
    expect(felt(contact(NO_CONTACT, [URL_ + "contact"]))).toBe(false);
    expect(detectFindings(snapshot({ pages: [...status(403, "members"), ...status(503, "shop")] }))).toEqual([]);
  });
});
