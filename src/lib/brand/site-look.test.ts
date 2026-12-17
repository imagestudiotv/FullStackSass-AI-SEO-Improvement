import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { cssColour, cssRules } from "./css-colours";
import { checkedPicture, readLogoPixels } from "./page-images";
import { siteLookOf, type LookReaders } from "./read-site-look";
import { logoAddress, logoAddresses, pagePictures, readSiteLook, relatedLinks, siteColours, siteLinks, sitePhone, stylesheetAddresses } from "./site-look";

/* A made-up shop, "Northfield Tools" (shop.example): black and yellow, with a WordPress theme around it. */

const page = (body: string, head = "") => `<!doctype html><html lang="en-GB"><head>${head}</head><body class="home">${body}</body></html>`;
const SHOP_CSS = `
  /* theme */
  :root { --theme-primary: #ffb81c; --grey: #777; }
  body { background: #fff; color: #222 }
  a { color: #1a1a1a }
  .btn { background-color: var(--theme-primary); color: #111 }
  .btn:hover { background-color: #0044cc }
  .site-footer { background: #1b2a41 }
  .cookie-banner .btn { background: #22aa55 }
  .tawk-button, .whatsapp-chat { background: #25d366 }
  .social-facebook { background: #1877f2 }
  .alert-danger { background: #dc2626 }
  .unused-theme-button { background: #8a2be2 }
  @media print { .btn { background: #00ffff } }
  @media (prefers-color-scheme: dark) { body { background: #000 } }
`;
const SHOP = page(`<header><a class="btn" href="/shop">Shop</a></header><div class="cookie-banner"><button class="btn" style="background:#22aa55">OK</button></div><footer class="site-footer"></footer>`);

describe("reading CSS", () => {
  it("reads colours however they are written, and none that is see-through", () => {
    const vars = new Map([["--p", "24 95% 53%"], ["--rgb", "234, 88, 12"], ["--a", "var(--b, #0a7)"]]);
    expect(cssColour("#FFB81C")).toBe("#ffb81c");
    expect(cssColour("#0a7")).toBe("#00aa77");
    expect(cssColour("rgb(255 184 28 / 90%)")).toBe("#ffb81c");
    expect(cssColour("rgba(255,184,28,.2)")).toBeNull();
    expect(cssColour("hsl(var(--p))", vars)).toBe("#f97015");
    expect(cssColour("rgb(var(--rgb))", vars)).toBe("#ea580c");
    expect(cssColour("var(--a)", vars)).toBe("#00aa77");
    expect(cssColour("1px solid oklch(62.8% 0.2577 29.23)")).toBe("#ff0000");
    expect(cssColour("inherit")).toBeNull();
    expect(cssColour("url(/a.png) no-repeat")).toBeNull();
  });

  it("goes through @media and @supports, skips print, dark mode, fonts and broken ends", () => {
    const rules = cssRules(`@import "x.css"; @font-face{font-family:a;src:url(b)} @media (min-width:1px){ .a{color:red;color:#123456} @supports (gap:1px){.b{fill:#abcdef}} } @media print{.c{color:#111}} .d{color:#222222} /* open`);
    expect(rules).toEqual([
      { selector: ".a", declarations: [["color", "#123456"]] },
      { selector: ".b", declarations: [["fill", "#abcdef"]] },
      { selector: ".d", declarations: [["color", "#222222"]] },
    ]);
    expect(cssRules(".a{color:#123")).toEqual([{ selector: ".a", declarations: [["color", "#123"]] }]);
  });
});

describe("the colours of a website", () => {
  it("are the ones of its buttons and theme, not of its cookie box, chat, social icons, messages or unused rules", () => {
    expect(siteColours(SHOP, [SHOP_CSS])).toEqual({ color: "#ffb81c", colorFrom: "css_variable", second: null, dark: false, background: null });
  });

  it("ignore a framework's own colour unless the site means it", () => {
    const bootstrap = ".btn-primary{background-color:#0d6efd} a{color:#0d6efd}";
    const html = page('<a class="btn btn-primary" href="/x">Book</a>');
    expect(siteColours(html, [bootstrap]).color).toBeNull();
    expect(siteColours(page('<a class="btn btn-primary" href="/x">Book</a>', '<meta name="theme-color" content="#0d6efd">'), [bootstrap]).color).toBe("#0d6efd");
  });

  it("are none for a black, white and grey site, and none from one weak sign", () => {
    expect(siteColours(page('<a class="btn" href="/x">Book</a>'), [".btn{background:#000} body{background:#fff;color:#333} a{color:#555}"]).color).toBeNull();
    expect(siteColours(page('<p class="note">x</p>'), [".note{background:#e11d48}"])).toMatchObject({ color: null, colorFrom: null, second: null });
  });

  it("take the logo's colour when the pages say nothing, and prefer the colour both agree on", () => {
    const logo = { colours: [{ hex: "#c81e1e", share: 0.5 }], tone: "dark" as const, photo: false };
    expect(siteColours(page("<p>Hello</p>"), [], logo)).toMatchObject({ color: "#c81e1e", colorFrom: "logo" });
    const two = ".btn{background:#2563eb} .cta{background:#c62020}";
    expect(siteColours(page('<a class="btn">a</a><a class="cta">b</a>'), [two], logo)).toMatchObject({ color: "#c62020", second: "#2563eb" });
  });

  it("know a dark site by its own background, not by a dark mode it also has", () => {
    expect(siteColours(page("<p>x</p>"), ["body{background:#0b0f19}.btn{background:#22d3ee}"])).toMatchObject({ dark: true, background: "#0b0f19" });
    expect(siteColours(page("<p>x</p>"), ["body{background:#fff} .dark body{background:#0b0f19} body.dark-mode{background:#000}"])).toMatchObject({ dark: false, background: null });
  });
});

describe("the rest of the look", () => {
  it("finds the business's own logo, never one of its clients'", () => {
    const html = page(`<div class="clients"><img class="logo" src="/c/acme-logo.png"></div><header><a href="/" class="site-logo"><img data-src="/img/north.png" src="data:image/gif;base64,xx" alt="Northfield"></a></header>`);
    expect(logoAddress(html, "https://shop.example/")).toBe("https://shop.example/img/north.png");
    expect(logoAddress(page('<div class="clients"><img class="logo" src="/c/acme-logo.png"></div>'), "https://shop.example/")).toBeNull();
  });

  it("takes the telephone number the site links or declares, as it writes it, and no example number", () => {
    expect(sitePhone(page('<a href="tel:+44 20 7946 0958">020 7946 0958</a><a href="tel:+442079460958"><i></i></a><a href="tel:01632960123">x</a>'))).toEqual({ text: "020 7946 0958", href: "tel:+442079460958" });
    expect(sitePhone(page('<a href="tel:+442079460958">Call now</a>'))).toEqual({ text: "+442079460958", href: "tel:+442079460958" });
    expect(sitePhone(page('<script type="application/ld+json">{"@type":"Store","telephone":"+44 20 7946 0958"}</script>'))?.href).toBe("tel:+442079460958");
    for (const none of ['<a href="tel:1234567890">1234567890</a>', '<a href="tel:0000000000">0</a>', "<p>Call 020 7946 0958</p>", ""]) expect(sitePhone(page(none))).toBeNull();
  });

  it("lists the site's pages by its own names, and finds the ones about an article", () => {
    const links = siteLinks(
      page(`<nav><a href="/">Home</a><a href="/tillers/">Garden tillers (12)</a><a href="/trailers/">Trailers</a><a href="/blog/a-post">A post</a><a href="/cart">Cart</a><a href="https://other.example/x">Other</a></nav><main><a href="/services/repair">Tool repair</a><a href="/services/x">Read more</a><a href="/the-weather">Weather</a><a href="/p/1">Only 99 €</a></main>`),
      "https://shop.example/",
    );
    expect(links).toEqual([
      { url: "https://shop.example/tillers/", text: "Garden tillers" },
      { url: "https://shop.example/trailers/", text: "Trailers" },
      { url: "https://shop.example/services/repair", text: "Tool repair" },
    ]);
    expect(relatedLinks(links, "How to choose a tiller for a small garden", "Northfield Tools").map((link) => link.text)).toEqual(["Garden tillers"]);
    // The business's own name is no subject.
    expect(relatedLinks(links, "Why Northfield Tools", "Northfield Tools")).toEqual([]);
  });

  it("never counts the colours a theme comes with, unless the logo has them too", () => {
    const astra = ":root{--ast-global-color-primary:#046bd2;--shop-accent:#ed303f}.btn{background:var(--ast-global-color-primary)}a{color:var(--shop-accent)}";
    expect(siteColours(page('<a class="btn">a</a>'), [astra]).color).toBe("#ed303f");
    expect(siteColours(page('<a class="btn">a</a>'), [astra], { colours: [{ hex: "#046bd2", share: 0.5 }], tone: null, photo: false }).color).toBe("#046bd2");
  });

  it("offers the header's picture first and the declared logo too; a class that only contains the letters is none", () => {
    const declared = '<script type="application/ld+json">{"logo":{"@type":"ImageObject","url":"https://shop.example/real-logo.png"}}</script>';
    expect(logoAddresses(page('<header><div class="site-logo"><img src="/couple.webp"></div></header>', declared), "https://shop.example/")).toEqual(["https://shop.example/couple.webp", "https://shop.example/real-logo.png"]);
    expect(logoAddresses(page('<header><div class="catalogo"><img src="/couple.webp"></div></header>', declared), "https://shop.example/")).toEqual(["https://shop.example/real-logo.png"]);
  });

  it("does not take a theme's word on the page itself for a logo: every picture would be one", () => {
    const html = '<html><body class="home ast-mobile-inherit-site-logo"><main><a><img src="/couple.webp"></a></main><div class="site-logo"><img src="/north.png"></div></body></html>';
    expect(logoAddresses(html, "https://shop.example/")).toEqual(["https://shop.example/north.png"]);
  });

  it("tells a photograph from a logo", async () => {
    const noise = Buffer.from(Array.from({ length: 96 * 96 * 3 }, (_, i) => (i * 7919 + ((i * i) % 251) * 31) % 256));
    const photo = await sharp(noise, { raw: { width: 96, height: 96, channels: 3 } }).png().toBuffer();
    expect((await readLogoPixels(photo))?.photo).toBe(true);
    const boxed = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60"><rect width="200" height="60" fill="#fff"/><circle cx="30" cy="30" r="20" fill="#c81e1e"/></svg>')).png().toBuffer();
    expect((await readLogoPixels(boxed))?.photo).toBe(false);
  });

  it("keeps the picture itself, not the address of one release of a Next.js site", () => {
    const html = page('<main><img src="/_next/image?url=%2Ffeatures%2Fplan.jpg&amp;w=3840&amp;q=75&amp;dpl=dpl_x" alt="Plan"></main>');
    expect(pagePictures(html, "https://shop.example/features")).toEqual([{ url: "https://shop.example/features/plan.jpg", alt: "Plan" }]);
  });

  it("offers a page's own pictures: no logo, icon, small picture or the one every page is shared with", () => {
    const html = page(`<main><img src="/logo.png"><img src="/icon-x.webp"><img src="/s.jpg" width="80"><img src="/tiller.jpg" alt="A red tiller"></main>`, '<meta property="og:image" content="https://shop.example/share.jpg">');
    expect(pagePictures(html, "https://shop.example/tillers", new Set(["https://shop.example/share.jpg"]))).toEqual([{ url: "https://shop.example/tiller.jpg", alt: "A red tiller" }]);
  });

  it("reads the site's own stylesheets first, and none of the cookie box or the fonts", () => {
    const head = ["https://fonts.googleapis.com/css2?family=A", "/wp-content/plugins/cookie-law/style.css", "https://cdn.example/lib.css", "/wp-content/themes/north/style.css"].map((href) => `<link rel="stylesheet" href="${href}">`).join("");
    expect(stylesheetAddresses(page("", head), "https://shop.example/")).toEqual(["https://shop.example/wp-content/themes/north/style.css", "https://cdn.example/lib.css"]);
  });
});

const svg = (width: number, height: number, inner: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${inner}</svg>`)).png().toBuffer();
/** A picture with detail in it, as a photograph has. */
const photo = (width: number, height: number) => {
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < data.length; i++) data[i] = (i * 31 + (i >> 7) * 17) % 251;
  return sharp(data, { raw: { width, height, channels: 3 } }).png().toBuffer();
};

describe("pictures", () => {
  it("reads a logo's colour and the background it needs", async () => {
    const yellow = await readLogoPixels(await svg(200, 60, '<rect width="60" height="60" fill="#ffb81c"/><rect x="70" width="60" height="60" fill="#111"/>'));
    expect(yellow?.colours[0].hex).toBe("#ffb81c");
    expect(yellow?.tone).toBe("dark");
    expect((await readLogoPixels(await svg(200, 60, '<rect width="100" height="60" fill="#fff"/>')))?.tone).toBe("light");
    // On its own box it reads anywhere.
    expect((await readLogoPixels(await svg(200, 60, '<rect width="200" height="60" fill="#fff"/>')))?.tone).toBeNull();
    expect(await readLogoPixels(Buffer.from("<html>"))).toBeNull();
  });

  it("accepts a real picture only: large enough, no strip, no plain colour", async () => {
    expect(await checkedPicture(await photo(900, 600))).toMatchObject({ width: 720, height: 480 });
    expect(await checkedPicture(await photo(200, 150))).toBeNull();
    expect(await checkedPicture(await photo(1200, 300))).toBeNull();
    expect(await checkedPicture(await svg(800, 600, '<rect width="800" height="600" fill="#ffb81c"/>'))).toBeNull();
    expect(await checkedPicture(Buffer.from("not a picture"))).toBeNull();
  });
});

describe("the look of a website", () => {
  const readers = async (over: Partial<LookReaders> = {}): Promise<LookReaders> => {
    const picture = await photo(800, 600);
    const pages: Record<string, string> = {
      "https://shop.example/": page(`<header><img class="custom-logo" src="/north.png"><nav><a href="/products/tiller">Tiller</a><a href="/contact">Contact</a></nav><a class="btn">x</a></header>`, '<link rel="stylesheet" href="/theme.css">'),
      "https://shop.example/products/tiller": page('<main><h1>Tiller T4</h1><img src="/t4.jpg" alt="Tiller T4"></main>'),
      "https://shop.example/contact": page('<a href="tel:+442079460958">020 7946 0958</a>'),
    };
    return {
      page: async (url) => (pages[url] ? { html: pages[url], url } : null),
      stylesheet: async (url) => (url.endsWith("/theme.css") ? SHOP_CSS : null),
      image: async (url) => (url.endsWith("/t4.jpg") ? picture : null),
      ...over,
    };
  };

  it("is put together from its homepage, stylesheet and pages, and survives being stored", async () => {
    const look = await siteLookOf({ url: "https://shop.example/" }, await readers());
    expect(look).toMatchObject({
      host: "shop.example", color: "#ffb81c", dark: false, language: "en-GB", logo: null,
      phone: { text: "020 7946 0958", href: "tel:+442079460958" },
      page: { url: "https://shop.example/products/tiller", text: "Tiller" },
      picture: { url: "https://shop.example/t4.jpg", width: 720, height: 540, alt: "Tiller T4", pageUrl: "https://shop.example/products/tiller" },
    });
    expect(readSiteLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
  });

  it("is null when the homepage cannot be read, and leaves out what is not there", async () => {
    expect(await siteLookOf({ url: "https://shop.example/" }, await readers({ page: async () => null }))).toBeNull();
    const bare = await siteLookOf({ url: "https://shop.example/" }, await readers({ page: async (url) => (url === "https://shop.example/" ? { html: page("<p>Hello</p>"), url } : null), stylesheet: async () => null }));
    expect(bare).toMatchObject({ color: null, second: null, logo: null, phone: null, picture: null, page: null, links: [] });
  });

  it("asks the homepage again when it did not answer the first time", async () => {
    const good = await readers();
    let asked = 0;
    const look = await siteLookOf({ url: "https://shop.example/" }, { ...good, page: async (url) => (url === "https://shop.example/" && ++asked === 1 ? null : good.page(url)) });
    expect(asked).toBe(2);
    expect(look?.color).toBe("#ffb81c");
  });

  it("reads a malformed stored value as nothing", () => {
    expect(readSiteLook(null)).toBeNull();
    expect(readSiteLook({ version: 1 })).toBeNull();
    expect(readSiteLook({ version: 1, host: "a.example", color: "red", logo: { url: "javascript:x" }, phone: { text: "1", href: "javascript:1" }, links: [{ url: "javascript:1", text: "x" }, 4] })).toMatchObject({ color: null, logo: null, phone: null, links: [] });
  });
});
